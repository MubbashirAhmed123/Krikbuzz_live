import { Schema, model } from 'mongoose';
import type { BallData } from '../simulator/matchState';

// One document per delivery. `seq` goes up by 1 for every ball of a match
// and never resets, so clients can say "give me everything after seq N".
const ballSchema = new Schema<BallData>(
  {
    matchId: { type: String, required: true },
    seq: { type: Number, required: true },
    game: { type: Number, required: true },
    innings: { type: Number, required: true },
    over: { type: Number, required: true },
    ballInOver: { type: Number, required: true },
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    batter: { type: String, required: true },
    nonStriker: { type: String, required: true },
    bowler: { type: String, required: true },
    runs: { type: Number, required: true },
    extras: { type: Number, required: true },
    extraType: { type: String, enum: ['wide', 'noball', null], default: null },
    isLegal: { type: Boolean, required: true },
    isWicket: { type: Boolean, required: true },
    wicketType: { type: String, default: null },
    commentary: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// No two balls in the same match can share a seq.
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
// Used to load all balls of the current game.
ballSchema.index({ matchId: 1, game: 1, seq: 1 });

export const Ball = model<BallData>('Ball', ballSchema);
