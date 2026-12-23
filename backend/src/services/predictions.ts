import { prisma } from '../config/db';
import { PredictionBucket, scorePrediction } from './cricketMath';

/**
 * Determines whether predictions for (innings, over) are locked.
 * Locked if the match has moved past that innings or any ball has been bowled in that over.
 */
export function isOverLocked(currentInnings: number, targetInnings: number, ballsBowledInTargetOver: number): boolean {
  if (targetInnings < currentInnings) return true;
  if (targetInnings === currentInnings && ballsBowledInTargetOver > 0) return true;
  return false;
}

/**
 * Scores all unscored predictions for a completed over.
 */
export async function scoreOverPredictions(matchId: string, innings: number, over: number): Promise<void> {
  const [overBalls, pendingPredictions] = await Promise.all([
    prisma.ball.findMany({
      where: { matchId, innings, over },
      select: { runs: true, extras: true },
    }),
    prisma.prediction.findMany({
      where: { matchId, innings, over, pointsAwarded: null },
    }),
  ]);

  if (pendingPredictions.length === 0) return;

  const actualOverRuns = overBalls.reduce((sum, b) => sum + b.runs + b.extras, 0);

  await Promise.all(
    pendingPredictions.map((pred) =>
      prisma.prediction.update({
        where: { id: pred.id },
        data: {
          pointsAwarded: scorePrediction(pred.bucket as PredictionBucket, actualOverRuns),
        },
      })
    )
  );
}
