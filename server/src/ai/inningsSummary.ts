// When an innings ends: a short summary + 3 highlights (AI, with a plain fallback).
import type { BallData, InningsScore } from '../simulator/matchState';
import { askGroqJson } from './groq';
import { onlyUsesKnownNumbers } from './numberGuard';
import { strikeRateOf } from './matchFacts';

export interface InningsSummaryResult {
  summary: string;
  highlights: string[];
}

export function inningsSummaryFacts(inn: InningsScore, balls: BallData[]) {
  const inningsBalls = balls.filter((b) => b.innings === inn.innings);
  const batters = inn.batters
    .filter((b) => b.balls > 0)
    .sort((a, b) => b.runs - a.runs)
    .map((b) => ({ name: b.name, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, strikeRate: strikeRateOf(b.runs, b.balls), out: b.isOut }));
  const bowlers = [...inn.bowlers]
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
    .map((b) => ({ name: b.name, overs: b.overs, runs: b.runs, wickets: b.wickets }));
  const runsPerOver = inn.runsPerOver.map((runs, i) => ({ over: i + 1, runs }));
  const bestOver = [...runsPerOver].sort((a, b) => b.runs - a.runs)[0] ?? null;

  return {
    innings: inn.innings,
    battingTeam: inn.battingTeam,
    bowlingTeam: inn.bowlingTeam,
    total: `${inn.runs}/${inn.wickets}`,
    runs: inn.runs,
    wickets: inn.wickets,
    overs: inn.overs,
    runRate: inn.runRate,
    extras: inn.extras,
    target: inn.target,
    batters,
    bowlers,
    runsPerOver,
    bestOver,
    wicketsFell: inningsBalls.filter((b) => b.isWicket).map((b) => ({ batter: b.batter, bowler: b.bowler, how: b.wicketType, at: `${b.over}.${b.ballInOver}` })),
  };
}

export function templateSummary(facts: ReturnType<typeof inningsSummaryFacts>): InningsSummaryResult {
  const highlights: string[] = [];
  const topBatter = facts.batters[0];
  const topBowler = facts.bowlers[0];
  if (topBatter) highlights.push(`${topBatter.name} top-scored with ${topBatter.runs} off ${topBatter.balls} balls.`);
  if (topBowler) highlights.push(`${topBowler.name} took ${topBowler.wickets} wicket${topBowler.wickets === 1 ? '' : 's'} for ${topBowler.runs} runs.`);
  if (facts.bestOver) highlights.push(`The biggest over was over ${facts.bestOver.over}, worth ${facts.bestOver.runs} runs.`);
  while (highlights.length < 3) highlights.push(`Extras contributed ${facts.extras} runs.`);

  return {
    summary: `${facts.battingTeam} finished on ${facts.total} in ${facts.overs} overs (run rate ${facts.runRate}).`,
    highlights: highlights.slice(0, 3),
  };
}

const SYSTEM_PROMPT = `You write a short innings summary for cricket fans using ONLY the JSON facts.
Reply as JSON: {"summary": "2 sentences max", "highlights": ["...", "...", "..."]} with exactly 3 highlights.
Never use a number that is not in the facts. Do not invent fielders, shots or events.`;

export async function generateInningsSummary(inn: InningsScore, balls: BallData[]): Promise<InningsSummaryResult> {
  const facts = inningsSummaryFacts(inn, balls);
  const ai = await askGroqJson<InningsSummaryResult>(
    [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: JSON.stringify(facts) },
    ],
    { maxTokens: 300, temperature: 0.5, timeoutMs: 10000 },
  );

  const valid =
    ai &&
    typeof ai.summary === 'string' &&
    Array.isArray(ai.highlights) &&
    ai.highlights.length === 3 &&
    ai.highlights.every((h) => typeof h === 'string') &&
    onlyUsesKnownNumbers(`${ai.summary} ${ai.highlights.join(' ')}`, facts);

  return valid ? { summary: ai.summary, highlights: ai.highlights } : templateSummary(facts);
}
