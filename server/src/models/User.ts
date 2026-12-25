import { Schema, model, Types } from 'mongoose';

export type Role = 'fan' | 'admin';

export interface UserDoc {
  _id: Types.ObjectId;
  email: string;
  passwordHash: string;
  name: string;
  role: Role;
  createdAt: Date;
}

const userSchema = new Schema<UserDoc>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    role: { type: String, enum: ['fan', 'admin'], default: 'fan' },
  },
  { timestamps: true },
);

export const User = model<UserDoc>('User', userSchema);

// The safe version of a user that we send to the browser (never the password hash).
export function toPublicUser(user: UserDoc) {
  return { id: user._id.toString(), email: user.email, name: user.name, role: user.role };
}
