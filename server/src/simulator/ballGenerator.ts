// Decides what happens on the next delivery (randomly, with realistic odds).
import type { BallData, MatchSetup, Scoreboard } from './matchState';
import { battingOrder } from './matchState';

type Outcome =
  | { kind: 'runs'; runs: number }
  | { kind: 'wicket'; wicketType: string }
  | { kind: 'wide' }
  | { kind: 'noball'; runs: number };

// Weights out of ~100. Change these to make the game more or less exciting.
const OUTCOME_WEIGHTS: { outcome: Outcome; weight: number }[] = [
  { outcome: { kind: 'runs', runs: 0 }, weight: 33 },
  { outcome: { kind: 'runs', runs: 1 }, weight: 30 },
  { outcome: { kind: 'runs', runs: 2 }, weight: 9 },
  { outcome: { kind: 'runs', runs: 3 }, weight: 1.5 },
  { outcome: { kind: 'runs', runs: 4 }, weight: 12 },
  { outcome: { kind: 'runs', runs: 6 }, weight: 6 },
  { outcome: { kind: 'wicket', wicketType: 'bowled' }, weight: 1.5 },
  { outcome: { kind: 'wicket', wicketType: 'caught' }, weight: 2.5 },
  { outcome: { kind: 'wicket', wicketType: 'lbw' }, weight: 1 },
  { outcome: { kind: 'wide' }, weight: 2.5 },
  { outcome: { kind: 'noball', runs: 0 }, weight: 0.5 },
  { outcome: { kind: 'noball', runs: 4 }, weight: 0.5 },
];

export function pickOutcome(random: () => number = Math.random): Outcome {
  const total = OUTCOME_WEIGHTS.reduce((sum, o) => sum + o.weight, 0);
  let roll = random() * total;
  for (const { outcome, weight } of OUTCOME_WEIGHTS) {
    roll -= weight;
    if (roll < 0) return outcome;
  }
  return { kind: 'runs', runs: 0 };
}

// Bowlers rotate every over: the last 5 players of the bowling team.
export function bowlerForOver(players: string[], over: number): string {
  const bowlers = players.slice(-5);
  return bowlers[over % bowlers.length];
}

// Creates the next ball for the current innings.
// Call only when the game is not finished.
export function createNextBall(
  board: Scoreboard,
  setup: MatchSetup,
  seq: number,
  random: () => number = Math.random,
): BallData {
  const inn = board.innings[board.innings.length - 1];
  const [firstBatting, secondBatting] = battingOrder(setup);
  const bowlingTeam = inn.innings === 1 ? secondBatting : firstBatting;

  const over = Math.floor(inn.legalBalls / 6);
  const legalSoFarInOver = inn.legalBalls % 6;
  const outcome = pickOutcome(random);

  const ball: BallData = {
    matchId: setup.matchId,
    seq,
    game: setup.game,
    innings: inn.innings,
    over,
    ballInOver: legalSoFarInOver, // fixed below for legal balls
    battingTeam: inn.battingTeam,
    bowlingTeam: inn.bowlingTeam,
    batter: inn.striker ?? 'Unknown',
    nonStriker: inn.nonStriker ?? 'Unknown',
    bowler: bowlerForOver(bowlingTeam.players, over),
    runs: 0,
    extras: 0,
    extraType: null,
    isLegal: true,
    isWicket: false,
    wicketType: null,
  };

  if (outcome.kind === 'runs') {
    ball.runs = outcome.runs;
  } else if (outcome.kind === 'wicket') {
    ball.isWicket = true;
    ball.wicketType = outcome.wicketType;
  } else if (outcome.kind === 'wide') {
    ball.extraType = 'wide';
    ball.extras = 1;
    ball.isLegal = false;
  } else if (outcome.kind === 'noball') {
    ball.extraType = 'noball';
    ball.extras = 1;
    ball.runs = outcome.runs;
    ball.isLegal = false;
  }

  if (ball.isLegal) ball.ballInOver = legalSoFarInOver + 1;
  return ball;
}
