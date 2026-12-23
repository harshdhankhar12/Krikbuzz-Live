import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { requireAuth } from '../middleware/auth';
import { isOverLocked } from '../services/predictions';

export const predictionsRouter = Router();

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(0),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

predictionsRouter.post('/:id/predictions', requireAuth, async (req, res) => {
  const matchId = req.params.id;
  const parsed = predictionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid prediction payload', details: parsed.error.flatten() });
    return;
  }

  const { innings, over, bucket } = parsed.data;
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  if (over >= match.oversLimit) {
    res.status(400).json({ error: `Over must be less than ${match.oversLimit}` });
    return;
  }

  const ballsInTargetOver = await prisma.ball.count({
    where: { matchId, innings, over },
  });

  if (isOverLocked(match.currentInnings, innings, ballsInTargetOver)) {
    res.status(409).json({ error: 'Predictions are locked once the over has started' });
    return;
  }

  const existing = await prisma.prediction.findUnique({
    where: {
      userId_matchId_innings_over: {
        userId: req.user!.id,
        matchId,
        innings,
        over,
      },
    },
  });

  if (existing) {
    res.status(409).json({ error: 'You already predicted this over' });
    return;
  }

  const prediction = await prisma.prediction.create({
    data: {
      userId: req.user!.id,
      matchId,
      innings,
      over,
      bucket,
    },
  });

  res.status(201).json({ prediction });
});

predictionsRouter.get('/:id/leaderboard', async (req, res) => {
  const matchId = req.params.id;
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const predictions = await prisma.prediction.findMany({
    where: { matchId },
    include: {
      user: {
        select: { id: true, name: true },
      },
    },
  });

  const totals = new Map<string, { userId: string; name: string; points: number; predictionsCount: number }>();

  for (const pred of predictions) {
    const entry = totals.get(pred.userId) ?? {
      userId: pred.user.id,
      name: pred.user.name,
      points: 0,
      predictionsCount: 0,
    };
    entry.points += pred.pointsAwarded ?? 0;
    entry.predictionsCount += 1;
    totals.set(pred.userId, entry);
  }

  const leaderboard = Array.from(totals.values()).sort(
    (a, b) => b.points - a.points || b.predictionsCount - a.predictionsCount || a.name.localeCompare(b.name)
  );

  res.json({ leaderboard });
});
