import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { publishMatchEvent } from '../config/redis';
import { requireAuth } from '../middleware/auth';
import { moderateChatMessage } from '../services/moderation';
import { checkChatRateLimit } from '../services/rateLimit';

export const chatRouter = Router();

const chatSchema = z.object({
  text: z.string().trim().min(1).max(500),
});

chatRouter.get('/:id/chat', async (req, res) => {
  const matchId = req.params.id;
  const messages = await prisma.chatMessage.findMany({
    where: { matchId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  res.json({
    messages: messages.reverse().map((m) => ({
      id: m.id,
      matchId: m.matchId,
      userId: m.userId,
      userName: m.userName,
      text: m.text,
      createdAt: m.createdAt.toISOString(),
    })),
  });
});

chatRouter.post('/:id/chat', requireAuth, async (req, res) => {
  const matchId = req.params.id;
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat message' });
    return;
  }

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const rate = await checkChatRateLimit(matchId, req.user!.id);
  if (!rate.allowed) {
    res.status(429).json({
      error: 'Rate limit exceeded (max 5 messages per 10 seconds)',
      retryAfterMs: rate.retryAfterMs,
    });
    return;
  }

  const mod = await moderateChatMessage(parsed.data.text);
  if (mod.blocked) {
    res.status(422).json({ error: mod.reason ?? 'Message blocked by moderation' });
    return;
  }

  const saved = await prisma.chatMessage.create({
    data: {
      matchId,
      userId: req.user!.id,
      userName: req.user!.name,
      text: parsed.data.text,
    },
  });

  const payload = {
    type: 'chat' as const,
    id: saved.id,
    matchId: saved.matchId,
    userId: saved.userId,
    userName: saved.userName,
    text: saved.text,
    createdAt: saved.createdAt.toISOString(),
  };

  await publishMatchEvent(matchId, payload);

  res.status(201).json({ message: payload });
});
