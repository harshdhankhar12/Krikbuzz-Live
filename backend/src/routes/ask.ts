import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { askMatchQuestion, buildMatchFactSheet } from '../services/ai';
import { toBallDto } from '../services/simulator';

export const askRouter = Router();

const askSchema = z.object({
  question: z.string().trim().min(2).max(300),
});

askRouter.post('/:id/ask', async (req, res) => {
  const matchId = req.params.id;
  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid question payload' });
    return;
  }

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const balls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' },
  });

  const factSheet = buildMatchFactSheet(match, balls.map(toBallDto));
  const answer = await askMatchQuestion(factSheet, parsed.data.question);

  res.json({ answer });
});
