import assert from 'node:assert/strict';
import WebSocket from 'ws';

const WS_BASE = process.env.WS_URL || 'ws://localhost:4000';
const API_BASE = process.env.API_URL || 'http://localhost:4000';
const CLIENT_COUNT = 50;

interface BallMsg {
  type: string;
  seq: number;
}

async function getAdminToken(): Promise<string> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@krikbuzz.live', password: 'Admin@1234' }),
  });
  const data = (await res.json()) as { token: string };
  return data.token;
}

async function triggerBall(adminToken: string): Promise<{ seq: number; sentAt: number; completedAt: number }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const sentAt = Date.now();
    const res = await fetch(`${API_BASE}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.status === 200) {
      const data = (await res.json()) as { ball: { seq: number } };
      return { seq: data.ball.seq, sentAt, completedAt: Date.now() };
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Failed to trigger simulated ball');
}

async function main() {
  console.log(`Connecting ${CLIENT_COUNT} concurrent WS clients to ${WS_BASE}/ws?matchId=demo&since=0...`);
  const adminToken = await getAdminToken();

  const receivedByClient = new Map<number, Map<number, number>>();
  const sockets: WebSocket[] = [];

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, idx) => {
      receivedByClient.set(idx, new Map());
      return new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=0`);
        sockets.push(ws);

        ws.on('open', () => resolve());
        ws.on('error', reject);
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString()) as BallMsg;
          if (msg.type === 'ball') {
            const clientMap = receivedByClient.get(idx)!;
            assert.ok(!clientMap.has(msg.seq), `Duplicate seq ${msg.seq} on client ${idx}`);
            clientMap.set(msg.seq, Date.now());
          }
        });
      });
    })
  );

  console.log(`✓ All ${CLIENT_COUNT} clients connected.`);

  // Trigger a live ball and assert all 50 clients receive it within 1000ms of broadcast
  const { seq: liveSeq, sentAt, completedAt } = await triggerBall(adminToken);
  await new Promise((r) => setTimeout(r, 800));

  let maxFanoutMs = 0;
  let maxTotalMs = 0;
  for (let i = 0; i < CLIENT_COUNT; i++) {
    const arrival = receivedByClient.get(i)!.get(liveSeq);
    assert.ok(arrival !== undefined, `Client ${i} missed live ball seq=${liveSeq}`);
    const fanoutLatency = Math.max(0, arrival - completedAt);
    maxFanoutMs = Math.max(maxFanoutMs, fanoutLatency);
    maxTotalMs = Math.max(maxTotalMs, Math.max(0, arrival - sentAt));
    assert.ok(fanoutLatency < 1000, `Client ${i} fan-out latency ${fanoutLatency}ms exceeded 1000ms`);
  }
  console.log(
    `✓ All ${CLIENT_COUNT} clients received seq=${liveSeq} (max fan-out: ${maxFanoutMs}ms < 1000ms, total w/ DB: ${maxTotalMs}ms).`
  );

  // Reconnect replay test: disconnect 10 clients, trigger 2 balls, reconnect with since=liveSeq
  for (let i = 0; i < 10; i++) {
    sockets[i].close();
  }
  await new Promise((r) => setTimeout(r, 200));

  const ballA = await triggerBall(adminToken);
  const ballB = await triggerBall(adminToken);

  await Promise.all(
    Array.from({ length: 10 }, (_, idx) => {
      return new Promise<void>((resolve, reject) => {
        const replayedSeqs: number[] = [];
        const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${liveSeq}`);
        sockets[idx] = ws;

        ws.on('error', reject);
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString()) as BallMsg;
          if (msg.type === 'ball') {
            assert.ok(msg.seq > liveSeq, `Replayed seq ${msg.seq} should be > ${liveSeq}`);
            assert.ok(!replayedSeqs.includes(msg.seq), `Duplicate replayed seq ${msg.seq}`);
            replayedSeqs.push(msg.seq);
            if (replayedSeqs.includes(ballA.seq) && replayedSeqs.includes(ballB.seq)) {
              assert.ok(
                replayedSeqs.indexOf(ballA.seq) < replayedSeqs.indexOf(ballB.seq),
                'Replay out of order'
              );
              resolve();
            }
          }
        });
      });
    })
  );

  console.log(`✓ All 10 reconnecting clients caught up with seq ${ballA.seq} & ${ballB.seq} in exact order.`);

  for (const ws of sockets) ws.close();
  console.log('\n50-CLIENT WS LOAD & REPLAY TEST PASSED!');
}

main().catch((err) => {
  console.error('WS load test failed:', err);
  process.exit(1);
});
