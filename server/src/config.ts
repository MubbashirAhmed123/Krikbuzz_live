// All settings come from environment variables (see .env.example).
// Read them once here so the rest of the code just imports `config`.
import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const isProduction = process.env.NODE_ENV === 'production';

export const config = {
  isProduction,
  port: Number(process.env.PORT || 4000),

  // Database. If empty in development, we start an in-memory MongoDB (see db.ts).
  mongoUri: process.env.MONGODB_URI || '',

  // Auth
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  adminEmail: process.env.ADMIN_EMAIL || (isProduction ? '' : 'admin@krikbuzz.dev'),
  adminPassword: process.env.ADMIN_PASSWORD || (isProduction ? '' : 'admin123'),

  // AI (Groq). If the key is empty, the app uses simple template fallbacks.
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
  // Max balls per minute that get AI commentary (the rest use templates). Keeps us inside Groq's free limits.
  aiCommentaryPerMinute: Number(process.env.AI_COMMENTARY_PER_MINUTE || 8),

  // Simulator
  runSimulator: process.env.RUN_SIMULATOR !== 'false',
  ballIntervalMs: Number(process.env.BALL_INTERVAL_MS || 2500),
  oversPerInnings: Number(process.env.OVERS_PER_INNINGS || 5),

  // Optional: set to scale the WebSocket hub across several server instances.
  redisUrl: process.env.REDIS_URL || '',

  // Which website(s) may call the API. Comma separated, or * for any.
  corsOrigin: process.env.CORS_ORIGIN || '*',
};

if (isProduction && config.jwtSecret === 'dev-only-secret-change-me') {
  throw new Error('JWT_SECRET must be set in production');
}
