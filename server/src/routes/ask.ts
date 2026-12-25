import { Router } from 'express';
import { getLiveScoreboard } from '../services/matchService';
import { buildMatchFacts } from '../ai/matchFacts';
import { askTheMatch } from '../ai/askMatch';
import { HttpError } from '../utils/httpError';
import { SlidingWindowRateLimiter } from '../utils/rateLimiter';

export const askRouter = Router();

const askLimiter = new SlidingWindowRateLimiter(10, 60_000); // 10 questions per minute per IP

// POST /api/matches/:id/ask  { question } -> { answer }
askRouter.post('/:id/ask', async (req, res) => {
  if (!askLimiter.tryHit(req.ip || 'unknown').allowed) throw new HttpError(429, 'Too many questions, wait a minute');

  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  if (!question) throw new HttpError(400, 'question is required');
  if (question.length > 300) throw new HttpError(400, 'Question too long (max 300 characters)');

  const { match, scoreboard, balls } = await getLiveScoreboard(req.params.id);
  const facts = buildMatchFacts(scoreboard, balls, { teamA: match.teamA.name, teamB: match.teamB.name });
  const { answer, source } = await askTheMatch(question, scoreboard, facts);

  res.json({ answer, source });
});
