// The ball simulator: bowls one ball every BALL_INTERVAL_MS, forever.
// When a game finishes, the next tick starts a new game (seq keeps going up).
// For each ball:
//   1. work out the next ball from the current scoreboard
//   2. save it to MongoDB (with the next seq)
//   3. publish it to every fan (WebSocket)
//   4. in the background: commentary, prediction scoring, innings summary
import { Match, MatchDoc } from '../models/Match';
import { Ball } from '../models/Ball';
import { publish } from '../realtime/pubsub';
import { buildScoreboard, BallData, MatchSetup, Scoreboard } from './matchState';
import { createNextBall } from './ballGenerator';
import { getCurrentGameBalls, toSetup } from '../services/matchService';
import { queueCommentary } from '../services/commentaryWorker';
import { scoreOver } from '../services/predictionService';
import { generateInningsSummary } from '../ai/inningsSummary';

export class MatchSimulator {
  readonly matchId: string;
  private intervalMs: number;
  private setup: MatchSetup | null = null;
  private balls: BallData[] = []; // balls of the current game, in memory
  private timer: NodeJS.Timeout | null = null;
  private busy = false; // true while a ball is being bowled

  constructor(matchId: string, intervalMs: number) {
    this.matchId = matchId;
    this.intervalMs = intervalMs;
  }

  get isRunning(): boolean {
    return this.timer !== null;
  }

  // Loads the match and the current game's balls (so a restart continues where it left off).
  async init(): Promise<void> {
    const match = await Match.findById(this.matchId).lean<MatchDoc>();
    if (!match) throw new Error(`Match ${this.matchId} not found`);
    this.setup = toSetup(match);
    this.balls = await getCurrentGameBalls(match);
    console.log(`[sim] ${this.matchId}: game ${this.setup.game}, ${this.balls.length} balls loaded`);
  }

  start(): void {
    if (this.timer) return;
    console.log(`[sim] ${this.matchId}: started, 1 ball every ${this.intervalMs}ms`);
    this.scheduleNext(0);
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    console.log(`[sim] ${this.matchId}: stopped`);
  }

  private scheduleNext(delayMs: number) {
    const timer = setTimeout(async () => {
      const startedAt = Date.now();
      try {
        await this.bowlOneBall();
      } catch (err) {
        console.error('[sim] error bowling ball:', err);
      }
      // Only continue if nobody called stop() (or start() again) meanwhile.
      if (this.timer === timer) {
        // Keep a steady rhythm: subtract the time spent bowling.
        const elapsed = Date.now() - startedAt;
        this.scheduleNext(Math.max(0, this.intervalMs - elapsed));
      }
    }, delayMs);
    this.timer = timer;
  }

  // Bowls exactly one ball. Also used by the admin "simulate" endpoint.
  async bowlOneBall(): Promise<BallData | null> {
    if (this.busy) return null; // never bowl two balls at the same time
    this.busy = true;
    try {
      if (!this.setup) await this.init();
      let board = buildScoreboard(this.setup!, this.balls);

      if (board.status === 'finished') {
        await this.startNewGame();
        board = buildScoreboard(this.setup!, this.balls);
      }

      // Reserve the next seq number in the database (atomic, so it's always unique).
      const updated = await Match.findByIdAndUpdate(this.matchId, { $inc: { lastSeq: 1 } }, { returnDocument: 'after' }).lean<MatchDoc>();
      const seq = updated!.lastSeq;

      const ball = createNextBall(board, this.setup!, seq);
      const saved = await Ball.create(ball);
      const savedBall: BallData = { ...ball, commentary: null, createdAt: saved.createdAt };
      this.balls.push(savedBall);

      const newBoard = buildScoreboard(this.setup!, this.balls);

      // Send to every fan right away.
      publish(this.matchId, {
        type: 'ball',
        matchId: this.matchId,
        seq,
        ball: savedBall,
        scoreboard: newBoard,
        sentAt: Date.now(),
      });

      // Background jobs: these never delay the next ball.
      queueCommentary(savedBall);
      this.afterBall(savedBall, board, newBoard).catch((err) => console.error('[sim] afterBall failed', err));

      return savedBall;
    } finally {
      this.busy = false;
    }
  }

  // Scores predictions when an over ends, and writes a summary when an innings ends.
  private async afterBall(ball: BallData, before: Scoreboard, after: Scoreboard) {
    const innBefore = before.innings[ball.innings - 1];
    const innAfter = after.innings[ball.innings - 1];

    const overFinished = (ball.isLegal && innAfter.legalBalls % 6 === 0) || (innAfter.isComplete && !innBefore.isComplete);
    if (overFinished) {
      const firstBallOfOver = this.balls.find((b) => b.innings === ball.innings && b.over === ball.over && b.game === ball.game);
      await scoreOver({
        matchId: this.matchId,
        game: ball.game,
        innings: ball.innings,
        over: ball.over,
        runs: innAfter.runsPerOver[ball.over] || 0,
        overStartedAt: new Date(firstBallOfOver?.createdAt ?? Date.now()),
      });
    }

    if (innAfter.isComplete && !innBefore.isComplete) {
      const gameBalls = [...this.balls];
      const result = await generateInningsSummary(innAfter, gameBalls);
      const summary = { game: ball.game, innings: ball.innings, ...result, createdAt: new Date() };
      await Match.updateOne({ _id: this.matchId }, { $push: { inningsSummaries: summary } });
      publish(this.matchId, { type: 'innings_summary', matchId: this.matchId, ...summary, result: after.result });
    }
  }

  private async startNewGame() {
    const updated = await Match.findByIdAndUpdate(this.matchId, { $inc: { game: 1 } }, { returnDocument: 'after' }).lean<MatchDoc>();
    this.setup = toSetup(updated!);
    this.balls = [];
    console.log(`[sim] ${this.matchId}: starting game ${this.setup.game}`);
    publish(this.matchId, {
      type: 'new_game',
      matchId: this.matchId,
      game: this.setup.game,
      scoreboard: buildScoreboard(this.setup, []),
    });
  }
}

// ---------- one simulator per match, kept here ----------

const simulators = new Map<string, MatchSimulator>();

export async function getOrCreateSimulator(matchId: string, intervalMs: number): Promise<MatchSimulator> {
  let sim = simulators.get(matchId);
  if (!sim) {
    sim = new MatchSimulator(matchId, intervalMs);
    await sim.init();
    simulators.set(matchId, sim);
  }
  return sim;
}

export async function startSimulator(matchId: string, intervalMs: number): Promise<MatchSimulator> {
  const sim = await getOrCreateSimulator(matchId, intervalMs);
  sim.start();
  return sim;
}

export function stopAllSimulators(): void {
  for (const sim of simulators.values()) sim.stop();
  simulators.clear();
}
