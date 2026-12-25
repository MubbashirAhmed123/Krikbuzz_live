// WebSocket hub: ws://host/ws?matchId=demo&since=42
// Connecting (or reconnecting) works like this:
//   1. We register the client first, in "replaying" mode. Live messages that
//      arrive now are kept in a buffer instead of being sent.
//   2. We load every ball with seq > since from MongoDB and send them in order.
//   3. We send the buffered live messages, skipping balls already sent.
//   4. From now on the client gets live messages directly.
// This guarantees: no missed balls, no duplicates, always in seq order.
import type { Server as HttpServer, IncomingMessage } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { Ball } from '../models/Ball';
import { Match } from '../models/Match';
import { getLiveScoreboard } from '../services/matchService';
import type { HubMessage } from './pubsub';

interface Client {
  ws: WebSocket;
  matchId: string;
  lastSentSeq: number;
  replaying: boolean;
  buffer: HubMessage[];
  isAlive: boolean;
}

const clientsByMatch = new Map<string, Set<Client>>();
let wss: WebSocketServer | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;

export function attachWebSocketServer(server: HttpServer): WebSocketServer {
  wss = new WebSocketServer({ noServer: true });

  // Only accept upgrades on the /ws path.
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }
    wss!.handleUpgrade(req, socket, head, (ws) => {
      handleConnection(ws, req).catch((err) => {
        console.error('[ws] connection error', err);
        ws.close(1011, 'server error');
      });
    });
  });

  // Every 30s, ping clients and drop the ones that stopped answering.
  heartbeatTimer = setInterval(() => {
    for (const clients of clientsByMatch.values()) {
      for (const client of clients) {
        if (!client.isAlive) {
          client.ws.terminate();
          continue;
        }
        client.isAlive = false;
        client.ws.ping();
      }
    }
  }, 30_000);

  return wss;
}

async function handleConnection(ws: WebSocket, req: IncomingMessage) {
  const url = new URL(req.url || '/', 'http://localhost');
  const matchId = url.searchParams.get('matchId') || 'demo';
  const sinceParam = url.searchParams.get('since');
  const since = sinceParam !== null && Number.isFinite(Number(sinceParam)) ? Number(sinceParam) : null;

  const match = await Match.findById(matchId).select('lastSeq').lean<{ lastSeq: number }>();
  if (!match) {
    ws.send(JSON.stringify({ type: 'error', error: 'Match not found' }));
    ws.close(4404, 'match not found');
    return;
  }

  // No `since`? Start from the newest ball right now: the fan gets every ball
  // bowled from this moment on (even one bowled while we are still connecting).
  const startSeq = since ?? match.lastSeq;

  // 1. Register first, in replay mode (live messages get buffered).
  const client: Client = {
    ws,
    matchId,
    lastSentSeq: startSeq,
    replaying: true,
    buffer: [],
    isAlive: true,
  };
  addClient(client);
  ws.on('pong', () => (client.isAlive = true));
  ws.on('close', () => removeClient(client));
  ws.on('error', () => removeClient(client));

  send(client, { type: 'hello', matchId, since });

  // 2. Replay every ball after startSeq (with `since`: the balls the fan missed;
  //    without: usually none, or one bowled during the connection).
  const missed = await Ball.find({ matchId, seq: { $gt: startSeq } })
    .sort({ seq: 1 })
    .select('-_id -__v')
    .lean();
  for (const ball of missed) {
    send(client, { type: 'ball', seq: ball.seq, matchId, ball, replay: true });
    client.lastSentSeq = ball.seq;
  }

  // Current scoreboard, so the client is fully up to date.
  const { scoreboard } = await getLiveScoreboard(matchId);
  send(client, { type: 'scoreboard', matchId, scoreboard });

  // 3. Flush whatever arrived while we were replaying.
  client.replaying = false;
  const buffered = client.buffer;
  client.buffer = [];
  for (const message of buffered) deliverToClient(client, message);

  send(client, { type: 'synced', matchId, lastSeq: client.lastSentSeq });
}

function addClient(client: Client) {
  let set = clientsByMatch.get(client.matchId);
  if (!set) {
    set = new Set();
    clientsByMatch.set(client.matchId, set);
  }
  set.add(client);
}

function removeClient(client: Client) {
  clientsByMatch.get(client.matchId)?.delete(client);
}

function send(client: Client, message: HubMessage) {
  if (client.ws.readyState === WebSocket.OPEN) client.ws.send(JSON.stringify(message));
}

function deliverToClient(client: Client, message: HubMessage, preSerialized?: string) {
  if (client.replaying) {
    client.buffer.push(message);
    return;
  }
  if (message.type === 'ball') {
    const seq = message.seq as number;
    if (seq <= client.lastSentSeq) return; // already sent during replay
    client.lastSentSeq = seq;
  }
  if (client.ws.readyState === WebSocket.OPEN) {
    client.ws.send(preSerialized ?? JSON.stringify(message));
  }
}

// Called by pubsub: send one message to every local fan of a match.
export function deliverToLocalClients(matchId: string, message: HubMessage) {
  const clients = clientsByMatch.get(matchId);
  if (!clients || clients.size === 0) return;
  const serialized = JSON.stringify(message); // serialize once, send to everyone
  for (const client of clients) deliverToClient(client, message, serialized);
}

export function connectedClientCount(matchId?: string): number {
  if (matchId) return clientsByMatch.get(matchId)?.size ?? 0;
  let total = 0;
  for (const set of clientsByMatch.values()) total += set.size;
  return total;
}

export function closeWebSocketServer() {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  for (const set of clientsByMatch.values()) for (const c of set) c.ws.terminate();
  clientsByMatch.clear();
  wss?.close();
}
