import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import { config } from './config';
import { HttpError } from './utils/httpError';
import { authRouter } from './routes/auth';
import { matchesRouter } from './routes/matches';
import { predictionsRouter } from './routes/predictions';
import { chatRouter } from './routes/chat';
import { askRouter } from './routes/ask';

// Builds the Express app.
export function createApp() {
  const app = express();

  app.set('trust proxy', 1); // so req.ip is the real client IP behind Render/Vercel
  app.use(cors({ origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()) }));
  app.use(express.json({ limit: '20kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/matches', predictionsRouter);
  app.use('/api/matches', chatRouter);
  app.use('/api/matches', askRouter);

  // Unknown API route
  app.use('/api', (_req, _res) => {
    throw new HttpError(404, 'Not found');
  });

  // Every error ends up here (Express 5 also catches errors thrown in async routes).
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message, ...err.extra });
      return;
    }
    // Bad JSON in the request body
    if ((err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON body' });
      return;
    }
    console.error('[error]', err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}
