// Turns the scoreboard + balls into a small, clear "facts" object.
// These facts are the only thing "Ask the match" is allowed to use.
import type { BallData, InningsScore, Scoreboard } from '../simulator/matchState';
import { formatOvers, round2 } from '../simulator/matchState';

export interface BatterFact {
  name: string;
  team: string;
  innings: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  status: string;
}

export interface BowlerFact {
  name: string;
  team: string;
  innings: number;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
}

export function strikeRateOf(runs: number, balls: number): number {
  return balls === 0 ? 0 : round2((runs * 100) / balls);
}

function inningsFacts(inn: InningsScore) {
  return {
    innings: inn.innings,
    battingTeam: inn.battingTeam,
    bowlingTeam: inn.bowlingTeam,
    score: `${inn.runs}/${inn.wickets}`,
    runs: inn.runs,
    wickets: inn.wickets,
    overs: inn.overs,
    runRate: inn.runRate,
    extras: inn.extras,
    fours: inn.batters.reduce((sum, b) => sum + b.fours, 0),
    sixes: inn.batters.reduce((sum, b) => sum + b.sixes, 0),
    runsPerOver: inn.runsPerOver.map((runs, i) => ({ over: i + 1, runs })),
    isComplete: inn.isComplete,
    ...(inn.innings === 2
      ? {
          target: inn.target,
          runsNeeded: inn.runsNeeded,
          ballsLeft: inn.ballsLeft,
          requiredRunRate: inn.requiredRunRate,
        }
      : {}),
  };
}

export function allBatters(board: Scoreboard): BatterFact[] {
  return board.innings.flatMap((inn) =>
    inn.batters
      .filter((b) => b.balls > 0 || b.isOut)
      .map((b) => ({
        name: b.name,
        team: inn.battingTeam,
        innings: inn.innings,
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        strikeRate: strikeRateOf(b.runs, b.balls),
        status: b.isOut ? `out (${b.howOut})` : 'not out',
      })),
  );
}

export function allBowlers(board: Scoreboard): BowlerFact[] {
  return board.innings.flatMap((inn) =>
    inn.bowlers.map((b) => ({
      name: b.name,
      team: inn.bowlingTeam,
      innings: inn.innings,
      overs: b.overs,
      runs: b.runs,
      wickets: b.wickets,
      economy: b.legalBalls === 0 ? 0 : round2((b.runs * 6) / b.legalBalls),
    })),
  );
}

export function topScorers(board: Scoreboard): BatterFact[] {
  const batters = allBatters(board);
  const best = Math.max(0, ...batters.map((b) => b.runs));
  return best === 0 ? [] : batters.filter((b) => b.runs === best);
}

export function bestBowlers(board: Scoreboard): BowlerFact[] {
  const bowlers = allBowlers(board);
  const mostWickets = Math.max(0, ...bowlers.map((b) => b.wickets));
  if (mostWickets === 0) return [];
  const withMost = bowlers.filter((b) => b.wickets === mostWickets);
  const fewestRuns = Math.min(...withMost.map((b) => b.runs));
  return withMost.filter((b) => b.runs === fewestRuns);
}

function describeBall(ball: BallData): string {
  const overBall = `${ball.over}.${ball.ballInOver}`;
  let what = `${ball.runs} run${ball.runs === 1 ? '' : 's'}`;
  if (ball.isWicket) what = `WICKET (${ball.wicketType})`;
  else if (ball.extraType === 'wide') what = 'wide';
  else if (ball.extraType === 'noball') what = `no-ball + ${ball.runs}`;
  return `${overBall} ${ball.bowler} to ${ball.batter}: ${what}`;
}

export function buildMatchFacts(board: Scoreboard, balls: BallData[], teams: { teamA: string; teamB: string }) {
  const current = board.innings[board.innings.length - 1];
  const lastWicketBall = [...balls].reverse().find((b) => b.isWicket);
  const lastBall = balls[balls.length - 1];

  return {
    teams: [teams.teamA, teams.teamB],
    status: board.status,
    result: board.result,
    oversPerInnings: board.oversPerInnings,
    currentInnings: board.currentInnings,
    innings: board.innings.map(inningsFacts),
    batters: allBatters(board),
    bowlers: allBowlers(board),
    topScorer: topScorers(board).map((b) => ({ name: b.name, runs: b.runs, balls: b.balls })),
    bestBowler: bestBowlers(board).map((b) => ({ name: b.name, wickets: b.wickets, runs: b.runs, overs: b.overs })),
    atTheCrease: { striker: current.striker, nonStriker: current.nonStriker },
    currentBowler: lastBall && lastBall.innings === current.innings ? lastBall.bowler : null,
    lastWicket: lastWicketBall
      ? {
          batter: lastWicketBall.batter,
          bowler: lastWicketBall.bowler,
          how: lastWicketBall.wicketType,
          at: `${lastWicketBall.over}.${lastWicketBall.ballInOver}`,
        }
      : null,
    lastSixBalls: balls.slice(-6).map(describeBall),
    totalBallsBowled: balls.length,
    legalBallsThisInnings: formatOvers(current.legalBalls),
  };
}

export type MatchFacts = ReturnType<typeof buildMatchFacts>;
