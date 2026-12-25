// Load test: connect N fans to the live match and check every ball reaches
// every fan within 1 second.
//   npm run loadtest -w server                                  (local, 50 clients)
//   npm run loadtest -w server -- wss://your-api.onrender.com 50 30
//                                     ^ url                    ^ clients ^ seconds
// "Spread" = time between the first and last client receiving the same ball.
// "Latency" = receive time minus the server's sentAt (only accurate on the
// same machine, because the clocks must match).
import WebSocket from 'ws';

const baseUrl = process.argv[2] || 'ws://localhost:4000';
const clientCount = Number(process.argv[3] || 50);
const durationSec = Number(process.argv[4] || 20);

const wsUrl = `${baseUrl.replace(/^http/, 'ws').replace(/\/$/, '')}/ws?matchId=demo`;

// seq -> list of receive times (one per client)
const receivedAt = new Map<number, number[]>();
const latencies: number[] = [];
const perClientSeqs: number[][] = [];

console.log(`Connecting ${clientCount} clients to ${wsUrl} for ${durationSec}s...`);

const sockets = Array.from({ length: clientCount }, (_, i) => {
  perClientSeqs[i] = [];
  const ws = new WebSocket(wsUrl);
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString());
    if (msg.type !== 'ball' || msg.replay) return;
    const now = Date.now();
    perClientSeqs[i].push(msg.seq);
    if (!receivedAt.has(msg.seq)) receivedAt.set(msg.seq, []);
    receivedAt.get(msg.seq)!.push(now);
    if (typeof msg.sentAt === 'number') latencies.push(now - msg.sentAt);
  });
  ws.on('error', (err) => console.error(`client ${i} error:`, err.message));
  return ws;
});

setTimeout(() => {
  sockets.forEach((ws) => ws.close());

  // Ignore the first and last ball (clients may have joined/left mid-way).
  const seqs = [...receivedAt.keys()].sort((a, b) => a - b).slice(1, -1);
  let worstSpread = 0;
  let incomplete = 0;
  for (const seq of seqs) {
    const times = receivedAt.get(seq)!;
    if (times.length < clientCount) incomplete++;
    worstSpread = Math.max(worstSpread, Math.max(...times) - Math.min(...times));
  }
  const outOfOrder = perClientSeqs.filter((list) => list.some((seq, i) => i > 0 && seq <= list[i - 1])).length;
  const sorted = [...latencies].sort((a, b) => a - b);
  const pct = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;

  console.log('\n===== Results =====');
  console.log(`Balls checked:            ${seqs.length}`);
  console.log(`Balls not seen by all:    ${incomplete}`);
  console.log(`Clients out of order:     ${outOfOrder}`);
  console.log(`Worst spread (ms):        ${worstSpread}`);
  console.log(`Latency p50 / p99 / max:  ${pct(50)} / ${pct(99)} / ${sorted[sorted.length - 1] ?? 0} ms`);
  const pass = seqs.length > 0 && incomplete === 0 && outOfOrder === 0 && pct(99) < 1000;
  console.log(pass ? '\nPASS ✅' : '\nFAIL ❌');
  process.exit(pass ? 0 : 1);
}, durationSec * 1000);
