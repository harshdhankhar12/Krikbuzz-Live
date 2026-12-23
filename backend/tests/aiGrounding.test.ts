import { describe, expect, it } from 'vitest';
import { answerFromFactSheetFallback, buildMatchFactSheet, fallbackCommentary } from '../src/services/ai';
import { BallDto } from '../src/types';

const sampleMatch = {
  id: 'demo',
  title: 'India vs Australia · T20 Live',
  teamA: 'IND',
  teamB: 'AUS',
  status: 'live',
  currentInnings: 1,
};

const sampleBalls: BallDto[] = [
  {
    id: 'b1',
    matchId: 'demo',
    seq: 1,
    innings: 1,
    over: 0,
    ballInOver: 1,
    isLegal: true,
    runs: 4,
    extras: 0,
    extraType: 'NONE',
    isWicket: false,
    batsman: 'R. Sharma',
    bowler: 'M. Starc',
    commentary: null,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'b2',
    matchId: 'demo',
    seq: 2,
    innings: 1,
    over: 0,
    ballInOver: 2,
    isLegal: true,
    runs: 6,
    extras: 0,
    extraType: 'NONE',
    isWicket: false,
    batsman: 'R. Sharma',
    bowler: 'M. Starc',
    commentary: null,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'b3',
    matchId: 'demo',
    seq: 3,
    innings: 1,
    over: 0,
    ballInOver: 3,
    isLegal: true,
    runs: 0,
    extras: 0,
    extraType: 'NONE',
    isWicket: true,
    batsman: 'R. Sharma',
    bowler: 'M. Starc',
    commentary: null,
    createdAt: new Date().toISOString(),
  },
];

describe('AI grounding & fact sheet', () => {
  it('computes exact top scorer, bowler, and scorecard from stored balls', () => {
    const factSheet = buildMatchFactSheet(sampleMatch, sampleBalls);

    expect(factSheet.scorecard.runs).toBe(10);
    expect(factSheet.scorecard.wickets).toBe(1);
    expect(factSheet.scorecard.overs).toBe('0.3');
    expect(factSheet.topScorers[0]).toMatchObject({
      name: 'R. Sharma',
      runs: 10,
      balls: 3,
      fours: 1,
      sixes: 1,
    });
    expect(factSheet.topBowlers[0]).toMatchObject({
      name: 'M. Starc',
      wickets: 1,
      runsConceded: 10,
    });
  });

  it('answers grounded questions and refuses out-of-scope questions', () => {
    const factSheet = buildMatchFactSheet(sampleMatch, sampleBalls);

    expect(answerFromFactSheetFallback(factSheet, 'Who is the top scorer?')).toContain('R. Sharma');
    expect(answerFromFactSheetFallback(factSheet, 'Who is the top scorer?')).toContain('10 runs');
    expect(answerFromFactSheetFallback(factSheet, 'What is the weather in Mumbai?')).toBe(
      'I cannot answer that from the current match data.'
    );
  });

  it('generates deterministic fallback commentary from ball data only', () => {
    expect(fallbackCommentary(sampleBalls[1])).toContain('SIX!');
    expect(fallbackCommentary(sampleBalls[2])).toContain('WICKET!');
  });
});
