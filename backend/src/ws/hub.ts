import http from 'http';
import { URL } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { prisma } from '../config/db';
import { getCachedBallsSince, subscribeAllMatchEvents } from '../config/redis';
import { computeScorecard } from '../services/cricketMath';
import { mergeReplayAndBuffer } from '../services/replayBuffer';
import { toBallDto } from '../services/simulator';
import { WsServerEvent } from '../types';

interface ClientState {
  ws: WebSocket;
  matchId: string;
  isReplaying: boolean;
  buffer: WsServerEvent[];
  lastSentSeq: number;
}

let activeWss: WebSocketServer | null = null;

export function getConnectedClientCount(): number {
  return activeWss ? activeWss.clients.size : 0;
}

export function attachWsHub(server: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });
  activeWss = wss;
  const clientsByMatch = new Map<string, Set<ClientState>>();

  subscribeAllMatchEvents((matchId, event) => {
    const clients = clientsByMatch.get(matchId);
    if (!clients || clients.size === 0) return;

    const serialized = JSON.stringify(event);
    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.isReplaying) {
        client.buffer.push(event);
        continue;
      }

      if (event.type === 'ball') {
        // Handle always-live demo match looping back to seq 1
        if (event.seq === 1 && client.lastSentSeq > 1) {
          client.lastSentSeq = 0;
        }
        if (event.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = event.seq;
      }

      client.ws.send(serialized);
    }
  });

  // 25s heartbeat keeps connections alive behind cloud proxies (Render/Cloudflare)
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, 25_000);

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  wss.on('connection', async (ws, req) => {
    const url = new URL(req.url ?? '/ws', 'http://localhost');
    const matchId = url.searchParams.get('matchId') || 'demo';
    const sinceParam = url.searchParams.get('since');
    const parsedSince = sinceParam !== null ? Number(sinceParam) : 0;
    const sinceSeq = Number.isFinite(parsedSince) ? Math.max(0, Math.floor(parsedSince)) : 0;

    const clientState: ClientState = {
      ws,
      matchId,
      isReplaying: true,
      buffer: [],
      lastSentSeq: sinceSeq,
    };

    let matchClients = clientsByMatch.get(matchId);
    if (!matchClients) {
      matchClients = new Set();
      clientsByMatch.set(matchId, matchClients);
    }
    matchClients.add(clientState);

    ws.on('close', () => {
      matchClients?.delete(clientState);
      if (matchClients && matchClients.size === 0) {
        clientsByMatch.delete(matchId);
      }
    });

    try {
      const replayedEvents = await loadReplayEvents(matchId, sinceSeq);
      if (ws.readyState !== WebSocket.OPEN) return;

      const { ordered, lastSeq } = mergeReplayAndBuffer(replayedEvents, clientState.buffer, sinceSeq);
      clientState.buffer = [];
      clientState.lastSentSeq = lastSeq;

      for (const event of ordered) {
        if (ws.readyState !== WebSocket.OPEN) break;
        ws.send(JSON.stringify(event));
      }

      clientState.isReplaying = false;
    } catch (err) {
      console.error('[ws] replay failed:', err);
      clientState.isReplaying = false;
    }
  });

  return wss;
}

async function loadReplayEvents(matchId: string, sinceSeq: number): Promise<WsServerEvent[]> {
  const cached = await getCachedBallsSince(matchId, sinceSeq);
  if (cached !== null) {
    return cached.map((raw) => JSON.parse(raw) as WsServerEvent);
  }

  const allBalls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' },
  });

  const missed = allBalls.filter((b) => b.seq > sinceSeq);
  if (missed.length === 0) return [];

  // Reconstruct progressive scorecards for each missed ball
  const events: WsServerEvent[] = [];
  for (const ball of missed) {
    const prefix = allBalls.filter((b) => b.innings === ball.innings && b.seq <= ball.seq);
    events.push({
      type: 'ball',
      ...toBallDto(ball),
      scorecard: computeScorecard(prefix),
    });
  }

  return events;
}
