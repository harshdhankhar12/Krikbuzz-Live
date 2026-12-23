import { describe, expect, it } from 'vitest';
import { mergeReplayAndBuffer } from '../src/services/replayBuffer';
import { WsServerEvent } from '../src/types';

function makeBall(seq: number): WsServerEvent {
  return {
    type: 'ball',
    id: `b-${seq}`,
    matchId: 'demo',
    seq,
    innings: 1,
    over: Math.floor((seq - 1) / 6),
    ballInOver: ((seq - 1) % 6) + 1,
    isLegal: true,
    runs: 1,
    extras: 0,
    extraType: 'NONE',
    isWicket: false,
    batsman: 'V. Kohli',
    bowler: 'M. Starc',
    commentary: null,
    createdAt: new Date().toISOString(),
    scorecard: {
      runs: seq,
      wickets: 0,
      legalBalls: seq,
      overs: `0.${seq}`,
      runRate: 6,
      extras: 0,
    },
  };
}

describe('mergeReplayAndBuffer', () => {
  it('replays missed balls and deduplicates overlapping live buffered balls', () => {
    const replayed = [makeBall(43), makeBall(44), makeBall(45)];
    const buffered = [makeBall(44), makeBall(45), makeBall(46)];

    const { ordered, lastSeq } = mergeReplayAndBuffer(replayed, buffered, 42);

    expect(lastSeq).toBe(46);
    expect(ordered.map((e) => (e.type === 'ball' ? e.seq : -1))).toEqual([43, 44, 45, 46]);
  });

  it('preserves non-ball events like commentary and chat during handoff', () => {
    const replayed = [makeBall(10)];
    const buffered: WsServerEvent[] = [
      { type: 'commentary', matchId: 'demo', seq: 10, commentary: 'Crisp drive!' },
      makeBall(11),
    ];

    const { ordered, lastSeq } = mergeReplayAndBuffer(replayed, buffered, 9);

    expect(lastSeq).toBe(11);
    expect(ordered.map((e) => e.type)).toEqual(['ball', 'commentary', 'ball']);
  });
});
