import { ExtraType } from '@prisma/client';
import { prisma } from '../config/db';
import { cacheRecentBall, clearCachedBalls, publishMatchEvent } from '../config/redis';
import { BallDto } from '../types';
import { buildMatchFactSheet, generateBallCommentary, generateInningsSummary } from './ai';
import { computeScorecard } from './cricketMath';
import { scoreOverPredictions } from './predictions';

const TEAM_A_BATTERS = ['R. Sharma', 'S. Gill', 'V. Kohli', 'S. Yadav', 'H. Pandya', 'R. Jadeja', 'A. Patel'];
const TEAM_B_BATTERS = ['T. Head', 'M. Marsh', 'S. Smith', 'G. Maxwell', 'M. Stoinis', 'T. David', 'P. Cummins'];
const TEAM_A_BOWLERS = ['J. Bumrah', 'M. Siraj', 'A. Singh', 'K. Yadav', 'A. Patel'];
const TEAM_B_BOWLERS = ['M. Starc', 'P. Cummins', 'J. Hazlewood', 'A. Zampa', 'M. Stoinis'];

interface OutcomeTemplate {
  runs: number;
  extras: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  weight: number;
}

const OUTCOMES: OutcomeTemplate[] = [
  { runs: 0, extras: 0, extraType: 'NONE', isLegal: true, isWicket: false, weight: 30 },
  { runs: 1, extras: 0, extraType: 'NONE', isLegal: true, isWicket: false, weight: 32 },
  { runs: 2, extras: 0, extraType: 'NONE', isLegal: true, isWicket: false, weight: 10 },
  { runs: 4, extras: 0, extraType: 'NONE', isLegal: true, isWicket: false, weight: 13 },
  { runs: 6, extras: 0, extraType: 'NONE', isLegal: true, isWicket: false, weight: 6 },
  { runs: 0, extras: 0, extraType: 'NONE', isLegal: true, isWicket: true, weight: 4 },
  { runs: 0, extras: 1, extraType: 'WD', isLegal: false, isWicket: false, weight: 3 },
  { runs: 1, extras: 1, extraType: 'NB', isLegal: false, isWicket: false, weight: 2 },
];

function pickOutcome(): OutcomeTemplate {
  const totalWeight = OUTCOMES.reduce((sum, item) => sum + item.weight, 0);
  let r = Math.random() * totalWeight;
  for (const item of OUTCOMES) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return OUTCOMES[0];
}

export function toBallDto(ball: {
  id: string;
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  isLegal: boolean;
  runs: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
  batsman: string;
  bowler: string;
  commentary: string | null;
  createdAt: Date;
}): BallDto {
  return {
    ...ball,
    createdAt: ball.createdAt.toISOString(),
  };
}

let simulationLock = false;

/**
 * Generates and persists the next ball for a match, caches it in Redis,
 * and broadcasts it via Pub/Sub. Loops the demo match cleanly after 2 innings.
 */
export async function simulateNextBall(matchId: string): Promise<{ ball: BallDto; scorecard: ReturnType<typeof computeScorecard> } | null> {
  if (simulationLock) return null;
  simulationLock = true;

  try {
    let match = await prisma.match.findUnique({
      where: { id: matchId },
      include: {
        balls: {
          orderBy: { seq: 'asc' },
          select: {
            seq: true,
            innings: true,
            runs: true,
            extras: true,
            isLegal: true,
            isWicket: true,
          },
        },
      },
    });
    if (!match) return null;

    const existingBalls = match.balls;

    const lastBall = existingBalls[existingBalls.length - 1];
    let nextSeq = lastBall ? lastBall.seq + 1 : 1;

    // Filter balls for current innings
    let innings = match.currentInnings;
    let inningsBalls = existingBalls.filter((b) => b.innings === innings);
    let scorecard = computeScorecard(inningsBalls);

    const inningsEnded = scorecard.legalBalls >= match.oversLimit * 6 || scorecard.wickets >= 10;

    if (inningsEnded) {
      if (innings === 1) {
        innings = 2;
        await prisma.match.update({
          where: { id: matchId },
          data: { currentInnings: 2, status: 'live' },
        });
        inningsBalls = [];
        scorecard = computeScorecard([]);
      } else if (matchId === 'demo') {
        // Loop forever for the always-live demo match: clear old deliveries & reset to innings 1
        await prisma.ball.deleteMany({ where: { matchId: 'demo' } });
        await prisma.prediction.deleteMany({ where: { matchId: 'demo' } });
        await clearCachedBalls('demo');
        const resetMatch = await prisma.match.update({
          where: { id: 'demo' },
          data: { currentInnings: 1, status: 'live' },
        });
        match = { ...resetMatch, balls: [] };
        innings = 1;
        nextSeq = 1;
        inningsBalls = [];
        scorecard = computeScorecard([]);
      } else {
        await prisma.match.update({
          where: { id: matchId },
          data: { status: 'completed' },
        });
        return null;
      }
    }

    const over = Math.floor(scorecard.legalBalls / 6);
    const outcome = pickOutcome();
    const ballInOver = outcome.isLegal
      ? (scorecard.legalBalls % 6) + 1
      : (scorecard.legalBalls % 6);

    const batters = innings === 1 ? TEAM_A_BATTERS : TEAM_B_BATTERS;
    const bowlers = innings === 1 ? TEAM_B_BOWLERS : TEAM_A_BOWLERS;

    const batsman = batters[Math.min(scorecard.wickets, batters.length - 1)];
    const bowler = bowlers[over % bowlers.length];

    const created = await prisma.ball.create({
      data: {
        matchId,
        seq: nextSeq,
        innings,
        over,
        ballInOver,
        isLegal: outcome.isLegal,
        runs: outcome.runs,
        extras: outcome.extras,
        extraType: outcome.extraType,
        isWicket: outcome.isWicket,
        batsman,
        bowler,
      },
    });

    const ballDto = toBallDto(created);
    const updatedScorecard = computeScorecard([...inningsBalls, created]);

    const wsEvent = {
      type: 'ball' as const,
      ...ballDto,
      scorecard: updatedScorecard,
    };

    void cacheRecentBall(matchId, ballDto.seq, JSON.stringify(wsEvent)).catch(() => undefined);
    await publishMatchEvent(matchId, wsEvent);

    const overCompleted = (created.isLegal && updatedScorecard.legalBalls % 6 === 0) || updatedScorecard.wickets >= 10;
    if (overCompleted) {
      await scoreOverPredictions(matchId, innings, over);
    }

    // Non-blocking AI commentary (M6a): never delays the <1s ball broadcast
    void generateBallCommentary(ballDto)
      .then(async (commentary) => {
        const updated = await prisma.ball.updateMany({
          where: { id: ballDto.id },
          data: { commentary },
        });
        if (updated.count === 0) return;
        await publishMatchEvent(matchId, {
          type: 'commentary',
          matchId,
          seq: ballDto.seq,
          commentary,
        });
      })
      .catch((err) => {
        console.warn('[ai] commentary generation failed:', (err as Error).message);
      });

    // Good-to-have G2: 3-highlight AI innings summary when an innings ends
    const inningsNowOver = updatedScorecard.legalBalls >= match.oversLimit * 6 || updatedScorecard.wickets >= 10;
    if (inningsNowOver) {
      const fullInningsBalls = await prisma.ball.findMany({
        where: { matchId, innings },
        orderBy: { seq: 'asc' },
      });
      const factSheet = buildMatchFactSheet(match, fullInningsBalls.map(toBallDto), innings);
      void generateInningsSummary(factSheet)
        .then((highlights) =>
          publishMatchEvent(matchId, {
            type: 'innings_summary',
            matchId,
            innings,
            highlights,
          })
        )
        .catch(() => undefined);
    }

    return { ball: ballDto, scorecard: updatedScorecard };
  } finally {
    simulationLock = false;
  }
}

let demoTimer: NodeJS.Timeout | null = null;

export function startDemoSimulator(intervalMs = 3000): void {
  if (demoTimer) return;
  demoTimer = setInterval(() => {
    simulateNextBall('demo').catch((err) => {
      console.error('[simulator] error:', err);
    });
  }, intervalMs);
  console.log(`[simulator] demo match loop started (every ${intervalMs}ms)`);
}

export function stopDemoSimulator(): void {
  if (demoTimer) {
    clearInterval(demoTimer);
    demoTimer = null;
  }
}
