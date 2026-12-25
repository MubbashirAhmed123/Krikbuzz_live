import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { getMatchOr404 } from '../services/matchService';
import { getLeaderboard, getMyPredictions, submitPrediction } from '../services/predictionService';

export const predictionsRouter = Router();

// POST /api/matches/:id/predictions  { innings, over, bucket }
predictionsRouter.post('/:id/predictions', requireAuth, async (req, res) => {
  const matchId = String(req.params.id);
  const { innings, over, bucket } = req.body ?? {};
  const prediction = await submitPrediction({
    matchId,
    user: { id: req.user!.id, name: req.user!.name },
    innings,
    over,
    bucket,
  });
  res.status(201).json({ prediction });
});

// GET /api/matches/:id/predictions/me  -> my predictions for the current game
predictionsRouter.get('/:id/predictions/me', requireAuth, async (req, res) => {
  const match = await getMatchOr404(String(req.params.id));
  res.json({ predictions: await getMyPredictions(match._id, req.user!.id, match.game) });
});

// GET /api/matches/:id/leaderboard
predictionsRouter.get('/:id/leaderboard', async (req, res) => {
  await getMatchOr404(req.params.id);
  res.json({ leaderboard: await getLeaderboard(req.params.id) });
});
