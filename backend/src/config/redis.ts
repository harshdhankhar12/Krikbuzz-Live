import { EventEmitter } from 'events';
import Redis from 'ioredis';
import { env } from './env';
import { WsServerEvent } from '../types';

const CHANNEL_PREFIX = 'krikbuzz:match:';
const localBus = new EventEmitter();
localBus.setMaxListeners(1000);

let redisReady = false;

function createRedisClient(name: string): Redis {
  const client = new Redis(env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    retryStrategy(times) {
      // Only stop retrying during initial startup if Redis is absent locally
      if (!redisReady && times > 3) return null;
      return Math.min(times * 300, 5000);
    },
  });

  client.on('error', (err) => {
    if (redisReady) {
      console.warn(`[redis:${name}] error:`, err.message);
    }
  });

  if (name === 'sub') {
    client.on('ready', () => {
      if (redisReady) {
        void client.psubscribe(`${CHANNEL_PREFIX}*`).catch(() => undefined);
      }
    });
  }

  return client;
}

export const redisPub = createRedisClient('pub');
export const redisSub = createRedisClient('sub');
export const redisCache = createRedisClient('cache');

export async function initRedis(): Promise<boolean> {
  try {
    await Promise.all([redisPub.connect(), redisSub.connect(), redisCache.connect()]);
    await redisSub.psubscribe(`${CHANNEL_PREFIX}*`);
    redisReady = true;
    console.log('[redis] connected (Pub/Sub + cache active)');
    return true;
  } catch (err) {
    console.warn('[redis] unavailable, falling back to in-process event bus:', (err as Error).message);
    redisReady = false;
    return false;
  }
}

export async function publishMatchEvent(matchId: string, event: WsServerEvent): Promise<void> {
  const payload = JSON.stringify(event);
  if (redisReady && redisPub.status === 'ready') {
    try {
      await redisPub.publish(`${CHANNEL_PREFIX}${matchId}`, payload);
      return;
    } catch (err) {
      console.warn('[redis:pub] publish failed, falling back to local bus:', (err as Error).message);
    }
  }
  localBus.emit(matchId, event);
}

export function subscribeAllMatchEvents(onEvent: (matchId: string, event: WsServerEvent) => void): () => void {
  const onRedisMessage = (_pattern: string, channel: string, message: string) => {
    if (!channel.startsWith(CHANNEL_PREFIX)) return;
    const matchId = channel.slice(CHANNEL_PREFIX.length);
    try {
      const event = JSON.parse(message) as WsServerEvent;
      onEvent(matchId, event);
    } catch {
      // Ignore malformed messages
    }
  };

  redisSub.on('pmessage', onRedisMessage);

  const onLocalEvent = (matchId: string, event: WsServerEvent) => {
    onEvent(matchId, event);
  };
  // Listen via wildcard wrapper on localBus
  const originalEmit = localBus.emit.bind(localBus);
  localBus.emit = (eventName: string | symbol, ...args: unknown[]) => {
    if (typeof eventName === 'string' && args[0]) {
      onLocalEvent(eventName, args[0] as WsServerEvent);
    }
    return originalEmit(eventName, ...args);
  };

  return () => {
    redisSub.off('pmessage', onRedisMessage);
  };
}

export async function cacheRecentBall(matchId: string, seq: number, ballJson: string): Promise<void> {
  if (!redisReady) return;
  const key = `krikbuzz:balls:${matchId}`;
  await redisCache.zadd(key, seq, ballJson);
  await redisCache.zremrangebyrank(key, 0, -201); // Keep last 200 balls in Redis
}

export async function getCachedBallsSince(matchId: string, sinceSeq: number): Promise<string[] | null> {
  if (!redisReady) return null;
  const key = `krikbuzz:balls:${matchId}`;
  const count = await redisCache.zcard(key);
  if (count === 0) return null;

  // Verify the oldest cached ball covers sinceSeq; otherwise fall back to Postgres
  const oldest = await redisCache.zrange(key, 0, 0, 'WITHSCORES');
  if (oldest.length >= 2 && Number(oldest[1]) > sinceSeq + 1) {
    return null;
  }

  return redisCache.zrangebyscore(key, sinceSeq + 1, '+inf');
}

export async function clearCachedBalls(matchId: string): Promise<void> {
  if (!redisReady) return;
  await redisCache.del(`krikbuzz:balls:${matchId}`);
}
