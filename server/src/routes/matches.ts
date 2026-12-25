import { Router } from 'express';
import { Match, MatchDoc } from '../models/Match';
import { Ball } from '../models/Ball';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { HttpError } from '../utils/httpError';
import { config } from '../config';
import { buildScoreboard } from '../simulator/matchState';
import { getOrCreateSimulator } from '../simulator/simulator';
import { getCurrentGameBalls, getLiveScoreboard, getMatchOr404, toPublicMatch, toSetup } from '../services/matchService';

export const matchesRouter = Router();

// GET /api/matches  -> list of matches with their current score
matchesRouter.get('/', async (_req, res) => {
  const matches = await Match.find().lean<MatchDoc[]>();
  const result = await Promise.all(
    matches.map(async (match) => {
      const scoreboard = buildScoreboard(toSetup(match), await getCurrentGameBalls(match));
      return { ...toPublicMatch(match), status: scoreboard.status, innings: scoreboard.innings.map((i) => ({ innings: i.innings, battingTeam: i.battingTeam, runs: i.runs, wickets: i.wickets, overs: i.overs })), result: scoreboard.result };
    }),
  );
  res.json({ matches: result });
});

// GET /api/matches/:id  -> match info + full scoreboard + the last 30 balls
matchesRouter.get('/:id', async (req, res) => {
  const { match, scoreboard, balls } = await getLiveScoreboard(req.params.id);
  res.json({ match: toPublicMatch(match), scoreboard, recentBalls: balls.slice(-30) });
});

// GET /api/matches/:id/balls?since=<seq>  -> every ball with seq > since, in order
matchesRouter.get('/:id/balls', async (req, res) => {
  await getMatchOr404(req.params.id);
  const since = req.query.since === undefined ? 0 : Number(req.query.since);
  if (!Number.isFinite(since)) throw new HttpError(400, 'since must be a number');

  const balls = await Ball.find({ matchId: req.params.id, seq: { $gt: since } })
    .sort({ seq: 1 })
    .select('-_id -__v')
    .lean();
  res.json({ balls });
});

// GET /api/matches/:id/scoreboard
matchesRouter.get('/:id/scoreboard', async (req, res) => {
  const { scoreboard } = await getLiveScoreboard(req.params.id);
  res.json({ scoreboard });
});

// POST /api/matches/:id/simulate  (admin only)
// body: { "action": "ball" (default) | "start" | "stop" }
matchesRouter.post('/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
  const matchId = String(req.params.id);
  await getMatchOr404(matchId);
  if (!config.runSimulator) throw new HttpError(503, 'The simulator runs on another server instance');

  const action = (req.body?.action as string) || 'ball';
  const sim = await getOrCreateSimulator(matchId, config.ballIntervalMs);

  if (action === 'start') {
    sim.start();
    res.json({ ok: true, running: sim.isRunning });
  } else if (action === 'stop') {
    sim.stop();
    res.json({ ok: true, running: sim.isRunning });
  } else if (action === 'ball') {
    const ball = await sim.bowlOneBall();
    res.json({ ok: true, running: sim.isRunning, ball });
  } else {
    throw new HttpError(400, 'action must be "ball", "start" or "stop"');
  }
});
