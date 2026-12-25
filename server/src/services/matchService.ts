import { Match, MatchDoc } from '../models/Match';
import { Ball } from '../models/Ball';
import { config } from '../config';
import { HttpError } from '../utils/httpError';
import { TEAM_A, TEAM_B } from '../simulator/teams';
import { buildScoreboard, BallData, MatchSetup, Scoreboard } from '../simulator/matchState';

export const DEMO_MATCH_ID = 'demo';

// Creates the always-live demo match the first time the server starts.
export async function ensureDemoMatch(): Promise<void> {
  const existing = await Match.exists({ _id: DEMO_MATCH_ID });
  if (existing) return;
  await Match.create({
    _id: DEMO_MATCH_ID,
    title: `${TEAM_A.name} vs ${TEAM_B.name}`,
    venue: 'Krikbuzz Demo Stadium',
    teamA: TEAM_A,
    teamB: TEAM_B,
    oversPerInnings: config.oversPerInnings,
    game: 1,
    lastSeq: 0,
  });
  console.log('[match] created demo match');
}

export async function getMatchOr404(matchId: string): Promise<MatchDoc> {
  const match = await Match.findById(matchId).lean<MatchDoc>();
  if (!match) throw new HttpError(404, 'Match not found');
  return match;
}

export function toSetup(match: MatchDoc): MatchSetup {
  return {
    matchId: match._id,
    game: match.game,
    teamA: match.teamA,
    teamB: match.teamB,
    oversPerInnings: match.oversPerInnings,
  };
}

// All balls of the match's current game, in order.
export async function getCurrentGameBalls(match: MatchDoc): Promise<BallData[]> {
  return Ball.find({ matchId: match._id, game: match.game })
    .sort({ seq: 1 })
    .select('-_id -__v')
    .lean<BallData[]>();
}

// Loads the match and rebuilds its scoreboard from the stored balls.
export async function getLiveScoreboard(
  matchId: string,
): Promise<{ match: MatchDoc; scoreboard: Scoreboard; balls: BallData[] }> {
  const match = await getMatchOr404(matchId);
  const balls = await getCurrentGameBalls(match);
  return { match, balls, scoreboard: buildScoreboard(toSetup(match), balls) };
}

// Public info about a match (no internal fields).
export function toPublicMatch(match: MatchDoc) {
  return {
    id: match._id,
    title: match.title,
    venue: match.venue,
    teamA: match.teamA,
    teamB: match.teamB,
    oversPerInnings: match.oversPerInnings,
    game: match.game,
    lastSeq: match.lastSeq,
    inningsSummaries: match.inningsSummaries.filter((s) => s.game === match.game),
  };
}
