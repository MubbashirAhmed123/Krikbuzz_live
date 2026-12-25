// Entry point: connect DB -> seed data -> start HTTP + WebSocket -> start simulator.
import http from 'http';
import { config } from './config';
import { connectDb } from './db';
import { createApp } from './app';
import { attachWebSocketServer, deliverToLocalClients } from './realtime/hub';
import { initPubSub } from './realtime/pubsub';
import { seedAdmin } from './services/adminSeed';
import { DEMO_MATCH_ID, ensureDemoMatch } from './services/matchService';
import { startSimulator } from './simulator/simulator';
import { isAiConfigured } from './ai/groq';

async function main() {
  await connectDb();
  await seedAdmin();
  await ensureDemoMatch();

  const app = createApp();
  const server = http.createServer(app);
  attachWebSocketServer(server);
  await initPubSub(deliverToLocalClients);

  if (config.runSimulator) {
    await startSimulator(DEMO_MATCH_ID, config.ballIntervalMs);
  } else {
    console.log('[sim] RUN_SIMULATOR=false: this instance only serves fans');
  }

  if (!isAiConfigured()) console.warn('[ai] GROQ_API_KEY not set: using template commentary and rule-based answers');

  server.listen(config.port, () => {
    console.log(`[server] http://localhost:${config.port}  (WebSocket: ws://localhost:${config.port}/ws?matchId=demo)`);
  });
}

main().catch((err) => {
  console.error('[server] failed to start', err);
  process.exit(1);
});
