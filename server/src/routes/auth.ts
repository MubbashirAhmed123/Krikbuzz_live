import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User, toPublicUser } from '../models/User';
import { requireAuth, signToken } from '../middleware/auth';
import { HttpError } from '../utils/httpError';
import { SlidingWindowRateLimiter } from '../utils/rateLimiter';

export const authRouter = Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Slow down password guessing: 20 attempts per minute per IP.
const authLimiter = new SlidingWindowRateLimiter(20, 60_000);

function checkAuthRateLimit(ip: string | undefined) {
  if (!authLimiter.tryHit(ip || 'unknown').allowed) throw new HttpError(429, 'Too many attempts, try again in a minute');
}

// POST /api/auth/signup  { email, password, name }
authRouter.post('/signup', async (req, res) => {
  checkAuthRateLimit(req.ip);
  const { email, password, name } = req.body ?? {};

  if (typeof email !== 'string' || !EMAIL_REGEX.test(email)) throw new HttpError(400, 'A valid email is required');
  if (typeof password !== 'string' || password.length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
  if (typeof name !== 'string' || name.trim().length < 1 || name.trim().length > 40) throw new HttpError(400, 'Name must be 1-40 characters');

  const exists = await User.exists({ email: email.toLowerCase() });
  if (exists) throw new HttpError(409, 'An account with this email already exists');

  // Everyone who signs up is a "fan". Admins are created by the server (see adminSeed.ts).
  const user = await User.create({
    email,
    name: name.trim(),
    role: 'fan',
    passwordHash: await bcrypt.hash(password, 10),
  });

  res.status(201).json({ token: signToken(user._id.toString()), user: toPublicUser(user) });
});

// POST /api/auth/login  { email, password }
authRouter.post('/login', async (req, res) => {
  checkAuthRateLimit(req.ip);
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') throw new HttpError(400, 'Email and password are required');

  const user = await User.findOne({ email: email.toLowerCase() });
  // Same message for "no such user" and "wrong password", so we don't leak which emails exist.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Invalid email or password');
  }

  res.json({ token: signToken(user._id.toString()), user: toPublicUser(user) });
});

// GET /api/auth/me
authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});
