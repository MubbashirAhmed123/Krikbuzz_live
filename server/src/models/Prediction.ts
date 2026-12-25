import { Schema, model, Types } from 'mongoose';
import { BUCKETS, Bucket } from '../services/predictionScoring';

export interface PredictionDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  userName: string;
  matchId: string;
  game: number;
  innings: number;
  over: number; // 0-based over index, same as ball.over
  bucket: Bucket;
  points: number | null; // null until the over is finished
  scored: boolean;
  late: boolean; // true if it arrived after the over had started
  actualRuns: number | null;
  createdAt: Date;
}

const predictionSchema = new Schema<PredictionDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
    matchId: { type: String, required: true },
    game: { type: Number, required: true },
    innings: { type: Number, required: true },
    over: { type: Number, required: true },
    bucket: { type: String, enum: BUCKETS, required: true },
    points: { type: Number, default: null },
    scored: { type: Boolean, default: false },
    late: { type: Boolean, default: false },
    actualRuns: { type: Number, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// The database itself guarantees one prediction per fan per over.
predictionSchema.index({ userId: 1, matchId: 1, game: 1, innings: 1, over: 1 }, { unique: true });
predictionSchema.index({ matchId: 1, game: 1, innings: 1, over: 1 });

export const Prediction = model<PredictionDoc>('Prediction', predictionSchema);
