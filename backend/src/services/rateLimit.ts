import { redisCache } from '../config/redis';

const WINDOW_MS = 10_000;
const MAX_MESSAGES = 5;

// In-memory sliding-window fallback when Redis is unavailable
const memoryWindows = new Map<string, number[]>();

export function checkMemoryRateLimit(key: string, now = Date.now()): { allowed: boolean; retryAfterMs: number } {
  const timestamps = (memoryWindows.get(key) ?? []).filter((ts) => now - ts < WINDOW_MS);
  if (timestamps.length >= MAX_MESSAGES) {
    const oldest = timestamps[0];
    memoryWindows.set(key, timestamps);
    return { allowed: false, retryAfterMs: Math.max(1, WINDOW_MS - (now - oldest)) };
  }
  timestamps.push(now);
  memoryWindows.set(key, timestamps);
  return { allowed: true, retryAfterMs: 0 };
}

export async function checkChatRateLimit(matchId: string, userId: string): Promise<{ allowed: boolean; retryAfterMs: number }> {
  const key = `krikbuzz:ratelimit:chat:${matchId}:${userId}`;
  const now = Date.now();

  if (redisCache.status === 'ready') {
    const windowStart = now - WINDOW_MS;
    await redisCache.zremrangebyscore(key, 0, windowStart);
    const count = await redisCache.zcard(key);
    if (count >= MAX_MESSAGES) {
      const oldest = await redisCache.zrange(key, 0, 0, 'WITHSCORES');
      const oldestTs = oldest.length >= 2 ? Number(oldest[1]) : now;
      return { allowed: false, retryAfterMs: Math.max(1, WINDOW_MS - (now - oldestTs)) };
    }
    await redisCache.zadd(key, now, `${now}-${Math.random()}`);
    await redisCache.pexpire(key, WINDOW_MS);
    return { allowed: true, retryAfterMs: 0 };
  }

  return checkMemoryRateLimit(key, now);
}
