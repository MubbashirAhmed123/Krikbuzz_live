import { Schema, model } from 'mongoose';

export interface TeamInfo {
  name: string;
  shortName: string;
  players: string[]; // batting order; the last 5 players bowl
}

export interface InningsSummary {
  game: number;
  innings: number;
  summary: string;
  highlights: string[];
  createdAt: Date;
}

export interface MatchDoc {
  _id: string; // e.g. "demo"
  title: string;
  venue: string;
  teamA: TeamInfo;
  teamB: TeamInfo;
  oversPerInnings: number;
  game: number; // the demo match loops forever; each loop is a new "game"
  lastSeq: number; // highest ball seq used so far (seq never resets)
  inningsSummaries: InningsSummary[];
}

const teamSchema = new Schema<TeamInfo>(
  {
    name: { type: String, required: true },
    shortName: { type: String, required: true },
    players: [{ type: String, required: true }],
  },
  { _id: false },
);

const summarySchema = new Schema<InningsSummary>(
  {
    game: Number,
    innings: Number,
    summary: String,
    highlights: [String],
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const matchSchema = new Schema<MatchDoc>({
  _id: { type: String, required: true },
  title: { type: String, required: true },
  venue: { type: String, default: '' },
  teamA: { type: teamSchema, required: true },
  teamB: { type: teamSchema, required: true },
  oversPerInnings: { type: Number, required: true },
  game: { type: Number, default: 1 },
  lastSeq: { type: Number, default: 0 },
  inningsSummaries: { type: [summarySchema], default: [] },
});

export const Match = model<MatchDoc>('Match', matchSchema);
