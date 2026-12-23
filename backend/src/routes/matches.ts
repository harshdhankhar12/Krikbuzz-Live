import { Router } from 'express';
import { prisma } from '../config/db';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { computeScorecard } from '../services/cricketMath';
import { simulateNextBall, toBallDto } from '../services/simulator';

export const matchesRouter = Router();

matchesRouter.get('/', async (_req, res) => {
  const matches = await prisma.match.findMany({
    orderBy: { createdAt: 'asc' },
  });

  const enriched = await Promise.all(
    matches.map(async (match) => {
      const inningsBalls = await prisma.ball.findMany({
        where: { matchId: match.id, innings: match.currentInnings },
        orderBy: { seq: 'asc' },
      });
      const lastBall = inningsBalls[inningsBalls.length - 1] ?? null;
      return {
        ...match,
        scorecard: computeScorecard(inningsBalls),
        lastSeq: lastBall?.seq ?? 0,
      };
    })
  );

  res.json({ matches: enriched });
});

matchesRouter.get('/:id/balls', async (req, res) => {
  const matchId = req.params.id;
  const sinceRaw = req.query.since;
  const since = typeof sinceRaw === 'string' && !Number.isNaN(Number(sinceRaw)) ? Number(sinceRaw) : 0;

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const balls = await prisma.ball.findMany({
    where: {
      matchId,
      seq: { gt: since },
    },
    orderBy: { seq: 'asc' },
  });

  res.json({ balls: balls.map(toBallDto) });
});

matchesRouter.post('/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
  const matchId = req.params.id;
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const result = await simulateNextBall(matchId);
  if (!result) {
    res.status(409).json({ error: 'Match already completed or simulation busy' });
    return;
  }

  res.json(result);
});
