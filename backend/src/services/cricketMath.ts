export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface BallLike {
  runs: number;
  extras: number;
  isLegal: boolean;
  isWicket: boolean;
}

export interface Scorecard {
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: number;
}

const BUCKET_ORDER: PredictionBucket[] = ['0-5', '6-10', '11+'];

/**
 * Formats legal deliveries into cricket overs notation (e.g., 6 -> "1.0", 7 -> "1.1").
 */
export function formatOvers(legalBalls: number): string {
  if (legalBalls <= 0) return '0.0';
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInCurrentOver = legalBalls % 6;
  return `${completedOvers}.${ballsInCurrentOver}`;
}

/**
 * Calculates current run rate (runs per over) from total runs and legal deliveries.
 */
export function calculateRunRate(totalRuns: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((totalRuns * 6) / legalBalls).toFixed(2));
}

/**
 * Computes an accurate scorecard from a sequence of deliveries.
 * Wides and no-balls add runs/extras but never advance legalBalls.
 */
export function computeScorecard(balls: BallLike[]): Scorecard {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;

  for (const ball of balls) {
    runs += ball.runs + ball.extras;
    extras += ball.extras;
    if (ball.isWicket) wickets += 1;
    if (ball.isLegal) legalBalls += 1;
  }

  return {
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(runs, legalBalls),
    extras,
  };
}

/**
 * Maps total runs scored in an over to the prediction bucket.
 */
export function getBucketForRuns(overRuns: number): PredictionBucket {
  if (overRuns <= 5) return '0-5';
  if (overRuns <= 10) return '6-10';
  return '11+';
}

/**
 * Scores a prediction: 10 for exact bucket, 3 for adjacent bucket, 0 otherwise.
 */
export function scorePrediction(predicted: PredictionBucket, actualOverRuns: number): number {
  const actualBucket = getBucketForRuns(actualOverRuns);
  const diff = Math.abs(BUCKET_ORDER.indexOf(predicted) - BUCKET_ORDER.indexOf(actualBucket));
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}
