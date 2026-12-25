// Pub/Sub: how a message gets from "something happened" to every WebSocket.
// - One server (default): publish() hands the message straight to the local hub.
// - Several servers (REDIS_URL set): publish() sends it to Redis, and every
//   server (including this one) receives it from Redis and sends it to its own
//   connected fans. This is how 2+ instances share the live feed.
import { createClient } from 'redis';
import { config } from '../config';

export interface HubMessage {
  type: string;
  [key: string]: unknown;
}

type Deliver = (matchId: string, message: HubMessage) => void;

const CHANNEL = 'krikbuzz:events';

let deliverLocally: Deliver = () => {};
let redisPublisher: ReturnType<typeof createClient> | null = null;
let redisSubscriber: ReturnType<typeof createClient> | null = null;

export async function initPubSub(deliver: Deliver): Promise<void> {
  deliverLocally = deliver;
  if (!config.redisUrl) {
    console.log('[pubsub] no REDIS_URL: single-instance mode');
    return;
  }

  redisPublisher = createClient({ url: config.redisUrl });
  redisSubscriber = redisPublisher.duplicate();
  redisPublisher.on('error', (err) => console.error('[pubsub] redis error', err.message));
  redisSubscriber.on('error', (err) => console.error('[pubsub] redis error', err.message));
  await redisPublisher.connect();
  await redisSubscriber.connect();

  await redisSubscriber.subscribe(CHANNEL, (raw) => {
    try {
      const { matchId, message } = JSON.parse(raw);
      deliverLocally(matchId, message);
    } catch (err) {
      console.error('[pubsub] bad message from redis', err);
    }
  });
  console.log('[pubsub] using Redis for multi-instance fan-out');
}

// Send a message to every fan watching `matchId`, on every server instance.
export function publish(matchId: string, message: HubMessage): void {
  if (redisPublisher) {
    redisPublisher.publish(CHANNEL, JSON.stringify({ matchId, message })).catch((err) => {
      console.error('[pubsub] publish failed, delivering locally only', err.message);
      deliverLocally(matchId, message);
    });
  } else {
    deliverLocally(matchId, message);
  }
}

export async function closePubSub(): Promise<void> {
  await redisSubscriber?.quit().catch(() => {});
  await redisPublisher?.quit().catch(() => {});
  redisSubscriber = null;
  redisPublisher = null;
}
