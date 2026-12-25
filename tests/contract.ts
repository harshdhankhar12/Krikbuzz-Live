import assert from 'node:assert/strict';

const BASE_URL = process.env.API_URL || 'http://localhost:4000';

async function request(path: string, options: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

async function main() {
  console.log(`Running contract tests against ${BASE_URL}...`);

  // 1. Health
  const health = await request('/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(health.body, { status: 'ok' });
  console.log('✓ GET /api/health');

  // 2. Signup (fan) + Login (admin)
  const uniqueEmail = `contract-${Date.now()}@krikbuzz.live`;
  const signup = await request('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email: uniqueEmail, password: 'Password123!', name: 'Contract Fan' }),
  });
  assert.equal(signup.status, 201);
  assert.ok(signup.body.token);
  assert.equal(signup.body.user.role, 'fan');
  const fanToken = signup.body.token as string;
  console.log('✓ POST /api/auth/signup (enforces fan role)');

  const adminLogin = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@krikbuzz.live', password: 'Admin@1234' }),
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.body.user.role, 'admin');
  const adminToken = adminLogin.body.token as string;
  console.log('✓ POST /api/auth/login (admin)');

  // 3. Matches & Balls
  const matches = await request('/api/matches');
  assert.equal(matches.status, 200);
  assert.ok(Array.isArray(matches.body.matches));
  assert.ok(matches.body.matches.some((m: { id: string }) => m.id === 'demo'));
  console.log('✓ GET /api/matches');

  const balls = await request('/api/matches/demo/balls?since=0');
  assert.equal(balls.status, 200);
  assert.ok(Array.isArray(balls.body.balls));
  console.log('✓ GET /api/matches/demo/balls?since=0');

  // 4. Simulate: 403 for fan, 200 for admin
  const simFan = await request('/api/matches/demo/simulate', { method: 'POST' }, fanToken);
  assert.equal(simFan.status, 403);
  const simAdmin = await request('/api/matches/demo/simulate', { method: 'POST' }, adminToken);
  assert.equal(simAdmin.status, 200);
  assert.ok(simAdmin.body.ball?.seq > 0);
  console.log('✓ POST /api/matches/demo/simulate (403 fan / 200 admin)');

  // 5. Predictions (future over) + Leaderboard
  const targetOver = 19;
  const pred1 = await request(
    '/api/matches/demo/predictions',
    { method: 'POST', body: JSON.stringify({ innings: 1, over: targetOver, bucket: '6-10' }) },
    fanToken
  );
  assert.ok(pred1.status === 201 || pred1.status === 409, `Unexpected status ${pred1.status}`);
  if (pred1.status === 201) {
    const predDup = await request(
      '/api/matches/demo/predictions',
      { method: 'POST', body: JSON.stringify({ innings: 1, over: targetOver, bucket: '11+' }) },
      fanToken
    );
    assert.equal(predDup.status, 409);
  }
  console.log('✓ POST /api/matches/demo/predictions (no double predictions)');

  const lb = await request('/api/matches/demo/leaderboard');
  assert.equal(lb.status, 200);
  assert.ok(Array.isArray(lb.body.leaderboard));
  console.log('✓ GET /api/matches/demo/leaderboard');

  // 6. Chat: moderation (422) + rate limit (429 on 6th msg in 10s)
  const abusive = await request(
    '/api/matches/demo/chat',
    { method: 'POST', body: JSON.stringify({ text: 'You are an idiot' }) },
    fanToken
  );
  assert.equal(abusive.status, 422);
  console.log('✓ POST /api/matches/demo/chat (422 moderation block)');

  const burst = await Promise.all(
    Array.from({ length: 5 }, (_, i) =>
      request(
        '/api/matches/demo/chat',
        { method: 'POST', body: JSON.stringify({ text: `Great shot #${i}` }) },
        fanToken
      )
    )
  );
  for (const okChat of burst) {
    assert.equal(okChat.status, 201);
  }
  const rateLimited = await request(
    '/api/matches/demo/chat',
    { method: 'POST', body: JSON.stringify({ text: '6th message' }) },
    fanToken
  );
  assert.equal(rateLimited.status, 429);
  console.log('✓ POST /api/matches/demo/chat (429 rate limit after 5 msgs/10s)');

  // 7. Ask the match
  const ask = await request('/api/matches/demo/ask', {
    method: 'POST',
    body: JSON.stringify({ question: 'Who is the top scorer?' }),
  });
  assert.equal(ask.status, 200);
  assert.equal(typeof ask.body.answer, 'string');
  assert.ok(ask.body.answer.length > 0);
  console.log('✓ POST /api/matches/demo/ask');

  console.log('\nALL CONTRACT TESTS PASSED!');
}

main().catch((err) => {
  console.error('Contract test failed:', err);
  process.exit(1);
});
