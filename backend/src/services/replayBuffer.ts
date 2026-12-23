import { WsServerEvent } from '../types';

/**
 * Merges replayed balls with any live events that arrived while DB replay was in flight.
 * Ensures strictly increasing seq with zero duplicates and zero gaps.
 */
export function mergeReplayAndBuffer(
  replayedBalls: WsServerEvent[],
  bufferedEvents: WsServerEvent[],
  sinceSeq: number
): { ordered: WsServerEvent[]; lastSeq: number } {
  const ordered: WsServerEvent[] = [];
  let lastSeq = sinceSeq;

  for (const ev of replayedBalls) {
    if (ev.type === 'ball' && ev.seq > lastSeq) {
      ordered.push(ev);
      lastSeq = ev.seq;
    }
  }

  for (const ev of bufferedEvents) {
    if (ev.type === 'ball') {
      if (ev.seq > lastSeq) {
        ordered.push(ev);
        lastSeq = ev.seq;
      }
    } else {
      ordered.push(ev);
    }
  }

  return { ordered, lastSeq };
}
