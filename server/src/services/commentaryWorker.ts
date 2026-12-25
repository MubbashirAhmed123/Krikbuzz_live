// Commentary runs in the background so it never slows down the live feed.
// The ball is sent to fans first; its commentary arrives a moment later as a
// separate { type: "commentary", seq, text } message.
import { Ball } from '../models/Ball';
import { publish } from '../realtime/pubsub';
import type { BallData } from '../simulator/matchState';
import { generateCommentary, templateCommentary } from '../ai/commentary';
import { config } from '../config';
import { SlidingWindowRateLimiter } from '../utils/rateLimiter';

const queue: BallData[] = [];
let working = false;

// If AI is slow and balls pile up, use the template for older balls so we never fall behind.
const MAX_AI_BACKLOG = 2;

// Groq limits how many requests we can make, so only some balls per minute get AI commentary
// (the rest use template lines). This leaves room for chat moderation and "Ask the match".
// Half of the budget is kept for big moments (wickets and boundaries).
const perMinute = config.aiCommentaryPerMinute;
const bigMomentBudget = new SlidingWindowRateLimiter(Math.ceil(perMinute / 2), 60_000);
const regularBudget = new SlidingWindowRateLimiter(Math.floor(perMinute / 2), 60_000);

function isBigMoment(ball: BallData): boolean {
  return ball.isWicket || ball.runs >= 4;
}

function shouldUseAi(ball: BallData): boolean {
  if (perMinute <= 0 || queue.length >= MAX_AI_BACKLOG) return false;
  if (isBigMoment(ball) && bigMomentBudget.tryHit('ai').allowed) return true;
  return regularBudget.tryHit('ai').allowed;
}

export function queueCommentary(ball: BallData): void {
  queue.push(ball);
  void processQueue();
}

async function processQueue() {
  if (working) return;
  working = true;
  try {
    while (queue.length > 0) {
      const ball = queue.shift()!;
      try {
        const text = shouldUseAi(ball) ? await generateCommentary(ball) : templateCommentary(ball);
        await Ball.updateOne({ matchId: ball.matchId, seq: ball.seq }, { $set: { commentary: text } });
        publish(ball.matchId, { type: 'commentary', matchId: ball.matchId, seq: ball.seq, text });
      } catch (err) {
        console.error('[commentary] failed for seq', ball.seq, err);
      }
    }
  } finally {
    working = false;
  }
}
