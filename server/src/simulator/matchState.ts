// The scoreboard is never stored. It is always rebuilt from the list of balls.
// This keeps one source of truth (the balls) and makes the maths easy to test.
// Both the simulator and the API use buildScoreboard().
import type { TeamInfo } from '../models/Match';

export type ExtraType = 'wide' | 'noball' | null;

// One delivery, exactly as stored in MongoDB and sent to clients.
export interface BallData {
  matchId: string;
  seq: number; // increases by 1 for every ball of the match, never resets
  game: number; // the demo match loops; each loop is a new game
  innings: number; // 1 or 2
  over: number; // 0-based over index (the first over is over 0, shown as "0.1", "0.2"...)
  ballInOver: number; // legal balls in this over after this delivery (1-6). Wides/no-balls repeat the previous number.
  battingTeam: string;
  bowlingTeam: string;
  batter: string; // the striker who faced this ball
  nonStriker: string;
  bowler: string;
  runs: number; // runs off the bat
  extras: number; // wides / no-ball runs
  extraType: ExtraType;
  isLegal: boolean; // wides and no-balls are not legal (they don't count towards the over)
  isWicket: boolean;
  wicketType: string | null;
  commentary?: string | null;
  createdAt?: Date | string;
}

export interface MatchSetup {
  matchId: string;
  game: number;
  teamA: TeamInfo;
  teamB: TeamInfo;
  oversPerInnings: number;
}

export interface BatterLine {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  howOut: string | null; // e.g. "b Yash Thakur" or "c & b ..."
}

export interface BowlerLine {
  name: string;
  legalBalls: number;
  overs: string; // "2.3"
  runs: number;
  wickets: number;
}

export interface InningsScore {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string; // e.g. "3.4" = 3 overs and 4 balls
  runRate: number;
  extras: number;
  batters: BatterLine[];
  bowlers: BowlerLine[];
  striker: string | null;
  nonStriker: string | null;
  lastOverStarted: number; // -1 if no ball bowled yet
  runsPerOver: number[]; // runsPerOver[0] = runs in the first over
  isComplete: boolean;
  target: number | null; // only for innings 2
  runsNeeded: number | null;
  ballsLeft: number | null;
  requiredRunRate: number | null;
}

export type MatchStatus = 'not_started' | 'live' | 'innings_break' | 'finished';

export interface Scoreboard {
  matchId: string;
  game: number;
  oversPerInnings: number;
  status: MatchStatus;
  currentInnings: number;
  innings: InningsScore[];
  result: string | null;
  lastSeq: number; // seq of the last ball in this game (0 if none)
  // The next over fans can still predict, or null if the game is over.
  predictionOpenFor: { innings: number; over: number } | null;
}

export const MAX_WICKETS = 10;

// ---------- small helpers ----------

export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function runRateOf(runs: number, legalBalls: number): number {
  if (legalBalls === 0) return 0;
  return round2((runs * 6) / legalBalls);
}

// Odd games: team A bats first. Even games: team B bats first.
export function battingOrder(setup: MatchSetup): [TeamInfo, TeamInfo] {
  return setup.game % 2 === 1 ? [setup.teamA, setup.teamB] : [setup.teamB, setup.teamA];
}

function newInnings(inningsNumber: number, batting: TeamInfo, bowling: TeamInfo): InningsScore {
  const [opener1, opener2] = batting.players;
  return {
    innings: inningsNumber,
    battingTeam: batting.name,
    bowlingTeam: bowling.name,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    extras: 0,
    batters: [newBatter(opener1), newBatter(opener2)],
    bowlers: [],
    striker: opener1,
    nonStriker: opener2,
    lastOverStarted: -1,
    runsPerOver: [],
    isComplete: false,
    target: null,
    runsNeeded: null,
    ballsLeft: null,
    requiredRunRate: null,
  };
}

function newBatter(name: string): BatterLine {
  return { name, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, howOut: null };
}

function findOrAddBowler(innings: InningsScore, name: string): BowlerLine {
  let bowler = innings.bowlers.find((b) => b.name === name);
  if (!bowler) {
    bowler = { name, legalBalls: 0, overs: '0.0', runs: 0, wickets: 0 };
    innings.bowlers.push(bowler);
  }
  return bowler;
}

function findOrAddBatter(innings: InningsScore, name: string): BatterLine {
  let batter = innings.batters.find((b) => b.name === name);
  if (!batter) {
    batter = newBatter(name);
    innings.batters.push(batter);
  }
  return batter;
}

function describeDismissal(wicketType: string | null, bowler: string): string {
  switch (wicketType) {
    case 'caught':
      return `c (fielder) b ${bowler}`;
    case 'lbw':
      return `lbw b ${bowler}`;
    case 'stumped':
      return `st b ${bowler}`;
    default:
      return `b ${bowler}`;
  }
}

// ---------- the main function ----------

// Builds the full scoreboard for one game from its balls (sorted by seq).
export function buildScoreboard(setup: MatchSetup, balls: BallData[]): Scoreboard {
  const [firstBatting, secondBatting] = battingOrder(setup);
  const maxLegalBalls = setup.oversPerInnings * 6;

  const innings: InningsScore[] = [newInnings(1, firstBatting, secondBatting)];

  for (const ball of balls) {
    // First ball of the 2nd innings? Make sure the 2nd innings exists.
    if (ball.innings === 2 && innings.length === 1) {
      innings.push(newInnings(2, secondBatting, firstBatting));
    }
    const inn = innings[ball.innings - 1];
    const totalRuns = ball.runs + ball.extras;

    // Team totals
    inn.runs += totalRuns;
    inn.extras += ball.extras;
    if (ball.isLegal) inn.legalBalls += 1;
    inn.lastOverStarted = Math.max(inn.lastOverStarted, ball.over);
    inn.runsPerOver[ball.over] = (inn.runsPerOver[ball.over] || 0) + totalRuns;

    // Batter: a wide is not a ball faced. A no-ball is.
    const batter = findOrAddBatter(inn, ball.batter);
    if (ball.extraType !== 'wide') batter.balls += 1;
    batter.runs += ball.runs;
    if (ball.runs === 4) batter.fours += 1;
    if (ball.runs === 6) batter.sixes += 1;

    // Bowler: wides and no-balls are charged to the bowler.
    const bowler = findOrAddBowler(inn, ball.bowler);
    bowler.runs += totalRuns;
    if (ball.isLegal) bowler.legalBalls += 1;
    bowler.overs = formatOvers(bowler.legalBalls);

    // Who is on strike for the next ball?
    if (ball.isWicket) {
      inn.wickets += 1;
      bowler.wickets += 1;
      batter.isOut = true;
      batter.howOut = describeDismissal(ball.wicketType, ball.bowler);

      // The new batter comes in at the striker's end.
      const battingTeam = ball.innings === 1 ? firstBatting : secondBatting;
      const nextBatterIndex = inn.wickets + 1; // openers are index 0 and 1
      if (inn.wickets < MAX_WICKETS && nextBatterIndex < battingTeam.players.length) {
        const newName = battingTeam.players[nextBatterIndex];
        findOrAddBatter(inn, newName);
        inn.striker = newName;
      } else {
        inn.striker = null;
      }
      inn.nonStriker = ball.nonStriker;
    } else {
      inn.striker = ball.batter;
      inn.nonStriker = ball.nonStriker;
      // Odd runs (1 or 3) = the batters crossed, so swap.
      if (ball.runs % 2 === 1) swapStrike(inn);
    }

    // End of over: batters swap ends.
    if (ball.isLegal && inn.legalBalls % 6 === 0) swapStrike(inn);

    // Is the innings over?
    if (ball.innings === 2) {
      inn.target = innings[0].runs + 1;
    }
    const allOut = inn.wickets >= MAX_WICKETS;
    const oversDone = inn.legalBalls >= maxLegalBalls;
    const targetReached = inn.target !== null && inn.runs >= inn.target;
    if (allOut || oversDone || targetReached) inn.isComplete = true;
  }

  // If the 1st innings is complete, show the 2nd innings (even before its first ball).
  if (innings[0].isComplete && innings.length === 1) {
    innings.push(newInnings(2, secondBatting, firstBatting));
  }

  // Final numbers for every innings
  for (const inn of innings) {
    inn.overs = formatOvers(inn.legalBalls);
    inn.runRate = runRateOf(inn.runs, inn.legalBalls);
    if (inn.innings === 2) {
      inn.target = innings[0].runs + 1;
      inn.runsNeeded = Math.max(0, inn.target - inn.runs);
      inn.ballsLeft = Math.max(0, maxLegalBalls - inn.legalBalls);
      inn.requiredRunRate = inn.ballsLeft > 0 ? round2((inn.runsNeeded * 6) / inn.ballsLeft) : null;
    }
  }

  const current = innings[innings.length - 1];
  const finished = innings.length === 2 && innings[1].isComplete;

  let status: MatchStatus = 'live';
  if (balls.length === 0) status = 'not_started';
  else if (finished) status = 'finished';
  else if (innings.length === 2 && innings[1].lastOverStarted === -1) status = 'innings_break';

  return {
    matchId: setup.matchId,
    game: setup.game,
    oversPerInnings: setup.oversPerInnings,
    status,
    currentInnings: current.innings,
    innings,
    result: finished ? describeResult(innings[0], innings[1]) : null,
    lastSeq: balls.length > 0 ? balls[balls.length - 1].seq : 0,
    predictionOpenFor: finished ? null : nextPredictableOver(current, setup.oversPerInnings),
  };
}

function swapStrike(inn: InningsScore) {
  const temp = inn.striker;
  inn.striker = inn.nonStriker;
  inn.nonStriker = temp;
}

// The first over of the current innings that has not started yet.
function nextPredictableOver(current: InningsScore, oversPerInnings: number) {
  const nextOver = current.lastOverStarted + 1;
  if (nextOver < oversPerInnings && !current.isComplete) {
    return { innings: current.innings, over: nextOver };
  }
  // No overs left in innings 1? Fans can predict the first over of innings 2.
  if (current.innings === 1) return { innings: 2, over: 0 };
  return null;
}

function describeResult(first: InningsScore, second: InningsScore): string {
  const target = first.runs + 1;
  if (second.runs >= target) {
    const wicketsLeft = MAX_WICKETS - second.wickets;
    return `${second.battingTeam} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
  }
  if (second.runs === first.runs) return 'Match tied';
  const margin = first.runs - second.runs;
  return `${first.battingTeam} won by ${margin} run${margin === 1 ? '' : 's'}`;
}
