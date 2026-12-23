import { describe, expect, it } from 'vitest';
import { isAbusiveHeuristic } from '../src/services/moderation';
import { isOverLocked } from '../src/services/predictions';
import { checkMemoryRateLimit } from '../src/services/rateLimit';

describe('predictions, rateLimit & moderation', () => {
  it('locks predictions once an over has started or innings has passed', () => {
    expect(isOverLocked(1, 1, 0)).toBe(false);
    expect(isOverLocked(1, 1, 1)).toBe(true);
    expect(isOverLocked(2, 1, 0)).toBe(true);
    expect(isOverLocked(1, 2, 0)).toBe(false);
  });

  it('enforces 5 chat messages per 10 seconds sliding window', () => {
    const key = `test-user-${Date.now()}`;
    const base = 1_000_000;

    for (let i = 0; i < 5; i++) {
      expect(checkMemoryRateLimit(key, base + i * 500).allowed).toBe(true);
    }

    const sixth = checkMemoryRateLimit(key, base + 3000);
    expect(sixth.allowed).toBe(false);
    expect(sixth.retryAfterMs).toBeGreaterThan(0);

    // After 10 seconds pass from first message, sending is allowed again
    expect(checkMemoryRateLimit(key, base + 10_001).allowed).toBe(true);
  });

  it('flags abusive chat messages while allowing cricket banter', () => {
    expect(isAbusiveHeuristic('What a six by Kohli!')).toBe(false);
    expect(isAbusiveHeuristic('IND will chase this easily')).toBe(false);
    expect(isAbusiveHeuristic('You are such an idiot')).toBe(true);
    expect(isAbusiveHeuristic('f*ck this umpire')).toBe(true);
  });
});
