import { Types } from 'mongoose';
import { Prediction, PredictionDoc } from '../models/Prediction';
import { HttpError } from '../utils/httpError';
import { publish } from '../realtime/pubsub';
import { Bucket, bucketForRuns, isValidBucket, pointsForPrediction } from './predictionScoring';
import { getLiveScoreboard } from './matchService';

export function toPublicPrediction(p: PredictionDoc) {
  return {
    id: p._id.toString(),
    matchId: p.matchId,
    game: p.game,
    innings: p.innings,
    over: p.over,
    bucket: p.bucket,
    points: p.points,
    scored: p.scored,
    late: p.late,
    actualRuns: p.actualRuns,
    createdAt: p.createdAt,
  };
}

interface SubmitInput {
  matchId: string;
  user: { id: string; name: string };
  innings: unknown;
  over: unknown;
  bucket: unknown;
}

// Validates and saves a prediction. Throws HttpError with a clear message if not allowed.
export async function submitPrediction(input: SubmitInput) {
  const { matchId, user, bucket } = input;
  const innings = Number(input.innings);
  const over = Number(input.over);

  if (!isValidBucket(bucket)) throw new HttpError(400, 'bucket must be one of "0-5", "6-10", "11+"');
  if (!Number.isInteger(innings) || (innings !== 1 && innings !== 2)) throw new HttpError(400, 'innings must be 1 or 2');

  const { match, scoreboard } = await getLiveScoreboard(matchId);
  if (!Number.isInteger(over) || over < 0 || over >= match.oversPerInnings) {
    throw new HttpError(400, `over must be a whole number from 0 to ${match.oversPerInnings - 1}`);
  }

  // Locking rules: you can only predict an over that has not started yet.
  if (scoreboard.status === 'finished') throw new HttpError(409, 'This game is finished, predictions are closed');
  if (innings < scoreboard.currentInnings) throw new HttpError(409, 'That innings is already over, prediction locked');
  if (innings === scoreboard.currentInnings) {
    const current = scoreboard.innings[innings - 1];
    if (current.isComplete) throw new HttpError(409, 'That innings is already over, prediction locked');
    if (over <= current.lastOverStarted) throw new HttpError(409, 'That over has already started, prediction locked');
  }

  try {
    const prediction = await Prediction.create({
      userId: new Types.ObjectId(user.id),
      userName: user.name,
      matchId,
      game: match.game,
      innings,
      over,
      bucket: bucket as Bucket,
    });
    return toPublicPrediction(prediction.toObject());
  } catch (err) {
    // 11000 = MongoDB "duplicate key": the unique index says one per fan per over.
    if ((err as { code?: number }).code === 11000) {
      throw new HttpError(409, 'You have already predicted this over');
    }
    throw err;
  }
}

// Called by the simulator when an over finishes.
// Predictions made after the over's first ball (`overStartedAt`) are "late" and get 0.
export async function scoreOver(args: {
  matchId: string;
  game: number;
  innings: number;
  over: number;
  runs: number;
  overStartedAt: Date;
}): Promise<number> {
  const { matchId, game, innings, over, runs, overStartedAt } = args;
  const predictions = await Prediction.find({ matchId, game, innings, over, scored: false }).lean<PredictionDoc[]>();

  if (predictions.length > 0) {
    await Prediction.bulkWrite(
      predictions.map((p) => {
        const late = p.createdAt >= overStartedAt;
        return {
          updateOne: {
            filter: { _id: p._id },
            update: { $set: { scored: true, late, actualRuns: runs, points: late ? 0 : pointsForPrediction(p.bucket, runs) } },
          },
        };
      }),
    );
  }

  publish(matchId, {
    type: 'over_scored',
    matchId,
    game,
    innings,
    over,
    runs,
    bucket: bucketForRuns(runs),
    predictionsScored: predictions.length,
  });
  return predictions.length;
}

// Total points per fan for this match (all games), highest first.
export async function getLeaderboard(matchId: string, limit = 20) {
  const rows = await Prediction.aggregate<{
    _id: Types.ObjectId;
    userName: string;
    points: number;
    predictions: number;
    exact: number;
  }>([
    { $match: { matchId } },
    {
      $group: {
        _id: '$userId',
        userName: { $last: '$userName' },
        points: { $sum: { $ifNull: ['$points', 0] } },
        predictions: { $sum: 1 },
        exact: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } },
      },
    },
    { $sort: { points: -1, exact: -1, userName: 1 } },
    { $limit: limit },
  ]);

  return rows.map((row, index) => ({
    rank: index + 1,
    userId: row._id.toString(),
    name: row.userName,
    points: row.points,
    predictions: row.predictions,
    exact: row.exact,
  }));
}

export async function getMyPredictions(matchId: string, userId: string, game: number) {
  const list = await Prediction.find({ matchId, userId, game }).sort({ innings: 1, over: 1 }).lean<PredictionDoc[]>();
  return list.map(toPublicPrediction);
}
