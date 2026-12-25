import mongoose from 'mongoose';
import { config } from './config';

let memoryServer: { stop: () => Promise<boolean> } | null = null;

// Connects to MongoDB.
// - If MONGODB_URI is set, we use it (MongoDB Atlas in production).
// - Otherwise, outside production, we start a throwaway in-memory MongoDB so
//   the app "just works" locally. Data is lost when the server stops.
export async function connectDb(uri = config.mongoUri): Promise<void> {
  let mongoUri = uri;

  if (!mongoUri) {
    if (config.isProduction) {
      throw new Error('MONGODB_URI must be set in production');
    }
    console.warn('[db] MONGODB_URI not set: starting an in-memory MongoDB (data is NOT saved)');
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const server = await MongoMemoryServer.create();
    memoryServer = server;
    mongoUri = server.getUri();
  }

  await mongoose.connect(mongoUri);
  console.log('[db] connected');
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
