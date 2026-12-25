// One line of commentary per ball, generated only from that ball's data.
import type { BallData } from '../simulator/matchState';
import { askGroq } from './groq';
import { onlyUsesKnownNumbers } from './numberGuard';

// The facts the AI is allowed to use: just this ball.
export function ballFacts(ball: BallData) {
  return {
    overBall: `${ball.over}.${ball.ballInOver}`,
    bowler: ball.bowler,
    batter: ball.batter,
    runsOffBat: ball.runs,
    extras: ball.extras,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
  };
}

// Always-available commentary without AI (the UI already shows "bowler to batter").
export function templateCommentary(ball: BallData): string {
  if (ball.isWicket) {
    if (ball.wicketType === 'caught') return `OUT! Caught! ${ball.batter} has to walk back, ${ball.bowler} strikes.`;
    if (ball.wicketType === 'lbw') return `OUT! ${ball.batter} trapped LBW by ${ball.bowler}, the finger goes up.`;
    return `OUT! ${ball.bowler} bowls ${ball.batter}! The stumps are rattled.`;
  }
  if (ball.extraType === 'wide') return 'Wide down the leg side. One extra.';
  if (ball.extraType === 'noball') {
    return ball.runs > 0 ? `No-ball, and ${ball.batter} smashes it for ${ball.runs}!` : 'No-ball! Overstepped. One extra.';
  }
  switch (ball.runs) {
    case 0:
      return `No run. ${ball.batter} defends solidly.`;
    case 1:
      return 'Pushed into the gap for a single.';
    case 2:
      return 'Driven into the deep, they come back for two.';
    case 3:
      return 'Great running between the wickets, three runs.';
    case 4:
      return `FOUR! ${ball.batter} cracks it to the boundary.`;
    case 6:
      return `SIX! ${ball.batter} sends it into the stands!`;
    default:
      return `${ball.runs} runs.`;
  }
}

const SYSTEM_PROMPT = `You are an energetic TV cricket commentator.
Write exactly ONE line (max 20 words) describing the delivery in the JSON.
Do not start with "<bowler> to <batter>" (the app already shows that).
Rules:
- Use ONLY the facts in the JSON. Do not mention the team score, totals, records, fielders' names or anything not given.
- Do not use any number that is not in the JSON.
- No emojis, no hashtags, no quotes around the line.`;

export async function generateCommentary(ball: BallData): Promise<string> {
  const facts = ballFacts(ball);
  const reply = await askGroq(
    [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: JSON.stringify(facts) },
    ],
    { maxTokens: 60, temperature: 0.9, timeoutMs: 4000 },
  );

  if (!reply) return templateCommentary(ball);

  const line = reply.split('\n')[0].replace(/^["']|["']$/g, '').trim();
  const looksOk = line.length > 0 && line.length <= 200 && onlyUsesKnownNumbers(line, facts);
  return looksOk ? line : templateCommentary(ball);
}
