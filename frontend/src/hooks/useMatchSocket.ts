'use client';

import { useEffect, useRef, useState } from 'react';
import { api, WS_BASE } from '@/lib/api';
import { BallEvent, ChatItem, MatchSummary, Scorecard, WsServerEvent } from '@/types';

export type ConnectionState = 'connecting' | 'live' | 'reconnecting' | 'offline';

const CACHE_KEY = 'krikbuzz_offline_cache_v1';

interface CachedSnapshot {
  match: MatchSummary | null;
  scorecard: Scorecard;
  balls: BallEvent[];
  lastSeq: number;
}

const DEFAULT_SCORECARD: Scorecard = {
  runs: 0,
  wickets: 0,
  legalBalls: 0,
  overs: '0.0',
  runRate: 0,
  extras: 0,
};

export function useMatchSocket(matchId: string) {
  const [match, setMatch] = useState<MatchSummary | null>(null);
  const [scorecard, setScorecard] = useState<Scorecard>(DEFAULT_SCORECARD);
  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatItem[]>([]);
  const [highlights, setHighlights] = useState<string[]>([]);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [loading, setLoading] = useState(true);

  const lastSeqRef = useRef(0);
  const retryRef = useRef(0);
  const wsRef = useRef<WebSocket | null>(null);
  const unmountedRef = useRef(false);
  const matchRef = useRef<MatchSummary | null>(null);

  // Save snapshot for PWA offline resilience
  const persistSnapshot = (nextMatch: MatchSummary | null, nextScorecard: Scorecard, nextBalls: BallEvent[], seq: number) => {
    try {
      const snap: CachedSnapshot = {
        match: nextMatch,
        scorecard: nextScorecard,
        balls: nextBalls.slice(-60),
        lastSeq: seq,
      };
      localStorage.setItem(`${CACHE_KEY}:${matchId}`, JSON.stringify(snap));
    } catch {
      // Ignore storage quota errors
    }
  };

  useEffect(() => {
    unmountedRef.current = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    // Hydrate offline cache immediately so UI renders fast even offline
    try {
      const cachedRaw = localStorage.getItem(`${CACHE_KEY}:${matchId}`);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as CachedSnapshot;
        if (cached.match) setMatch(cached.match);
        if (cached.scorecard) setScorecard(cached.scorecard);
        if (cached.balls?.length) {
          setBalls(cached.balls);
          lastSeqRef.current = cached.lastSeq || cached.balls[cached.balls.length - 1].seq;
        }
      }
    } catch {
      // Ignore corrupt cache
    }

    async function bootstrapAndConnect() {
      try {
        const [{ matches }, chatRes] = await Promise.all([
          api.getMatches(),
          api.getChatHistory(matchId),
        ]);
        if (unmountedRef.current) return;

        const current = matches.find((m) => m.id === matchId) ?? matches[0] ?? null;
        if (current) {
          matchRef.current = current;
          setMatch(current);
          setScorecard(current.scorecard);
        }
        setChatMessages(chatRes.messages);
      } catch {
        if (!navigator.onLine) {
          setConnection('offline');
        }
      } finally {
        if (!unmountedRef.current) setLoading(false);
      }

      connectWs();
    }

    function connectWs() {
      if (unmountedRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setConnection('offline');
        return;
      }

      const since = lastSeqRef.current;
      setConnection(since > 0 ? 'reconnecting' : 'connecting');

      const ws = new WebSocket(`${WS_BASE}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`);
      wsRef.current = ws;

      ws.onopen = () => {
        retryRef.current = 0;
        setConnection('live');
      };

      ws.onmessage = (ev) => {
        try {
          const event = JSON.parse(ev.data) as WsServerEvent;

          if (event.type === 'ball') {
            // Reset client seq tracking when always-live demo match loops back to seq 1
            if (event.seq === 1 && lastSeqRef.current > 1) {
              lastSeqRef.current = 0;
              setBalls([]);
            }
            if (event.seq <= lastSeqRef.current) return;
            lastSeqRef.current = event.seq;
            setScorecard(event.scorecard);
            setMatch((prev) =>
              prev ? { ...prev, currentInnings: event.innings, scorecard: event.scorecard, lastSeq: event.seq } : prev
            );
            setBalls((prev) => {
              const next = [...prev.filter((b) => b.seq !== event.seq), event].slice(-120);
              persistSnapshot(matchRef.current, event.scorecard, next, event.seq);
              return next;
            });
          } else if (event.type === 'commentary') {
            setBalls((prev) =>
              prev.map((b) => (b.seq === event.seq ? { ...b, commentary: event.commentary } : b))
            );
          } else if (event.type === 'chat') {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === event.id)) return prev;
              return [...prev, event].slice(-80);
            });
          } else if (event.type === 'innings_summary') {
            setHighlights(event.highlights);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (unmountedRef.current) return;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setConnection('offline');
          return;
        }
        setConnection('reconnecting');
        const delay = Math.min(1000 * 2 ** retryRef.current, 6000);
        retryRef.current += 1;
        reconnectTimer = setTimeout(connectWs, delay);
      };
    }

    const handleOnline = () => {
      if (wsRef.current?.readyState !== WebSocket.OPEN) {
        connectWs();
      }
    };
    const handleOffline = () => {
      setConnection('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    void bootstrapAndConnect();

    return () => {
      unmountedRef.current = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  const appendChatMessage = (msg: ChatItem) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev, msg].slice(-80);
    });
  };

  return {
    match,
    scorecard,
    balls,
    chatMessages,
    appendChatMessage,
    highlights,
    connection,
    loading,
    lastSeq: lastSeqRef.current,
  };
}
