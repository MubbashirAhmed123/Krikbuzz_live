// Shapes of the data the server sends. Kept in sync with server/src by hand.

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'fan' | 'admin';
}

export interface Ball {
  matchId: string;
  seq: number;
  game: number;
  innings: number;
  over: number;
  ballInOver: number;
  battingTeam: string;
  bowlingTeam: string;
  batter: string;
  nonStriker: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: 'wide' | 'noball' | null;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  commentary?: string | null;
  createdAt?: string;
}

export interface BatterLine {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  howOut: string | null;
}

export interface BowlerLine {
  name: string;
  legalBalls: number;
  overs: string;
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
  overs: string;
  runRate: number;
  extras: number;
  batters: BatterLine[];
  bowlers: BowlerLine[];
  striker: string | null;
  nonStriker: string | null;
  lastOverStarted: number;
  runsPerOver: number[];
  isComplete: boolean;
  target: number | null;
  runsNeeded: number | null;
  ballsLeft: number | null;
  requiredRunRate: number | null;
}

export interface Scoreboard {
  matchId: string;
  game: number;
  oversPerInnings: number;
  status: 'not_started' | 'live' | 'innings_break' | 'finished';
  currentInnings: number;
  innings: InningsScore[];
  result: string | null;
  lastSeq: number;
  predictionOpenFor: { innings: number; over: number } | null;
}

export interface Team {
  name: string;
  shortName: string;
  players: string[];
}

export interface InningsSummary {
  game: number;
  innings: number;
  summary: string;
  highlights: string[];
}

export interface MatchInfo {
  id: string;
  title: string;
  venue: string;
  teamA: Team;
  teamB: Team;
  oversPerInnings: number;
  game: number;
  lastSeq: number;
  inningsSummaries: InningsSummary[];
}

export interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export type Bucket = '0-5' | '6-10' | '11+';

export interface Prediction {
  id: string;
  game: number;
  innings: number;
  over: number;
  bucket: Bucket;
  points: number | null;
  scored: boolean;
  late: boolean;
  actualRuns: number | null;
}

export interface LeaderboardRow {
  rank: number;
  userId: string;
  name: string;
  points: number;
  predictions: number;
  exact: number;
}
