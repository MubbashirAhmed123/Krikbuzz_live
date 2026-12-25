import { Router } from 'express';
import { Types } from 'mongoose';
import { requireAuth } from '../middleware/auth';
import { ChatMessage, ChatMessageDoc, toPublicChat } from '../models/ChatMessage';
import { getMatchOr404 } from '../services/matchService';
import { moderateMessage } from '../ai/moderation';
import { publish } from '../realtime/pubsub';
import { HttpError } from '../utils/httpError';
import { SlidingWindowRateLimiter } from '../utils/rateLimiter';

export const chatRouter = Router();

export const CHAT_LIMIT = 5;
export const CHAT_WINDOW_MS = 10_000;
export const MAX_CHAT_LENGTH = 280;

// 5 messages per 10 seconds, per user per match.
export const chatLimiter = new SlidingWindowRateLimiter(CHAT_LIMIT, CHAT_WINDOW_MS);

// GET /api/matches/:id/chat  -> last 50 messages, oldest first
chatRouter.get('/:id/chat', async (req, res) => {
  await getMatchOr404(req.params.id);
  const messages = await ChatMessage.find({ matchId: req.params.id }).sort({ createdAt: -1 }).limit(50).lean<ChatMessageDoc[]>();
  res.json({ messages: messages.reverse().map(toPublicChat) });
});

// POST /api/matches/:id/chat  { text }
chatRouter.post('/:id/chat', requireAuth, async (req, res) => {
  const matchId = String(req.params.id);
  const user = req.user!;

  // 1. Rate limit first (cheap, and counts every attempt).
  const limit = chatLimiter.tryHit(`${user.id}:${matchId}`);
  if (!limit.allowed) {
    res.setHeader('Retry-After', Math.ceil(limit.retryAfterMs / 1000));
    throw new HttpError(429, `Slow down! Max ${CHAT_LIMIT} messages per ${CHAT_WINDOW_MS / 1000} seconds`, {
      retryAfterMs: limit.retryAfterMs,
    });
  }

  // 2. Validate
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text) throw new HttpError(400, 'text is required');
  if (text.length > MAX_CHAT_LENGTH) throw new HttpError(400, `Message too long (max ${MAX_CHAT_LENGTH} characters)`);
  await getMatchOr404(matchId);

  // 3. AI moderation: blocked messages get HTTP 422 and are not saved or broadcast.
  const moderation = await moderateMessage(text);
  if (!moderation.allowed) throw new HttpError(422, 'Message blocked by moderation', { reason: moderation.reason });

  // 4. Save and broadcast to everyone watching the match.
  const saved = await ChatMessage.create({ matchId, userId: new Types.ObjectId(user.id), userName: user.name, text });
  const message = toPublicChat(saved.toObject());
  publish(matchId, { type: 'chat', matchId, message });

  res.status(201).json({ message });
});
