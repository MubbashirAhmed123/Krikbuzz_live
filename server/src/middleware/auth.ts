import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { User, Role, UserDoc } from '../models/User';
import { HttpError } from '../utils/httpError';

// Adds `req.user` to Express's Request type.
declare global {
  namespace Express {
    interface Request {
      user?: { id: string; email: string; name: string; role: Role };
    }
  }
}

interface TokenPayload {
  userId: string;
}

export function signToken(userId: string): string {
  return jwt.sign({ userId } satisfies TokenPayload, config.jwtSecret, { expiresIn: '7d' });
}

// Requires "Authorization: Bearer <token>".
// We load the user from the DB on every request, so the role always comes
// from the database (never trusted from the client).
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw new HttpError(401, 'Missing or invalid Authorization header');

  let payload: TokenPayload;
  try {
    payload = jwt.verify(token, config.jwtSecret) as TokenPayload;
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }

  const user = await User.findById(payload.userId).lean<UserDoc>();
  if (!user) throw new HttpError(401, 'User no longer exists');

  req.user = { id: user._id.toString(), email: user.email, name: user.name, role: user.role };
  next();
}

// Use after requireAuth.
export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== 'admin') throw new HttpError(403, 'Admins only');
  next();
}
