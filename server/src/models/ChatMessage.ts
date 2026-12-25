import { Schema, model, Types } from 'mongoose';

export interface ChatMessageDoc {
  _id: Types.ObjectId;
  matchId: string;
  userId: Types.ObjectId;
  userName: string;
  text: string;
  createdAt: Date;
}

const chatSchema = new Schema<ChatMessageDoc>(
  {
    matchId: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
    text: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

chatSchema.index({ matchId: 1, createdAt: -1 });

export const ChatMessage = model<ChatMessageDoc>('ChatMessage', chatSchema);

export function toPublicChat(msg: ChatMessageDoc) {
  return {
    id: msg._id.toString(),
    matchId: msg.matchId,
    userId: msg.userId.toString(),
    userName: msg.userName,
    text: msg.text,
    createdAt: msg.createdAt,
  };
}
