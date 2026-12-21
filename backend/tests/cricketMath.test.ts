import { describe, expect, it } from 'vitest';
import {
  calculateRunRate,
  computeScorecard,
  formatOvers,
  getBucketForRuns,
  scorePrediction,
} from '../src/services/cricketMath';

describe('cricketMath', () => {
  it('formats legal balls into overs notation', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(7)).toBe('1.1');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('computes scorecard without counting wides or no-balls as legal deliveries', () => {
    const scorecard = computeScorecard([
      { runs: 4, extras: 0, isLegal: true, isWicket: false },
      { runs: 0, extras: 1, isLegal: false, isWicket: false }, // wide
      { runs: 6, extras: 1, isLegal: false, isWicket: false }, // no-ball + 6
      { runs: 0, extras: 0, isLegal: true, isWicket: true },   // wicket
      { runs: 1, extras: 0, isLegal: true, isWicket: false },
      { runs: 0, extras: 0, isLegal: true, isWicket: false },
      { runs: 2, extras: 0, isLegal: true, isWicket: false },
      { runs: 4, extras: 0, isLegal: true, isWicket: false },
    ]);

    expect(scorecard.runs).toBe(19);
    expect(scorecard.extras).toBe(2);
    expect(scorecard.wickets).toBe(1);
    expect(scorecard.legalBalls).toBe(6);
    expect(scorecard.overs).toBe('1.0');
    expect(scorecard.runRate).toBe(19);
  });

  it('handles zero legal balls in run rate calculation', () => {
    expect(calculateRunRate(3, 0)).toBe(0);
    expect(calculateRunRate(15, 12)).toBe(7.5);
  });

  it('maps runs to buckets and scores predictions accurately', () => {
    expect(getBucketForRuns(0)).toBe('0-5');
    expect(getBucketForRuns(5)).toBe('0-5');
    expect(getBucketForRuns(6)).toBe('6-10');
    expect(getBucketForRuns(10)).toBe('6-10');
    expect(getBucketForRuns(11)).toBe('11+');

    expect(scorePrediction('0-5', 4)).toBe(10);
    expect(scorePrediction('0-5', 8)).toBe(3);
    expect(scorePrediction('0-5', 14)).toBe(0);
    expect(scorePrediction('6-10', 12)).toBe(3);
    expect(scorePrediction('11+', 15)).toBe(10);
  });
});
