# Krikbuzz Live 🏏

A real-time cricket match centre: live scoreboard, ball-by-ball AI commentary, over predictions with a leaderboard, moderated fan chat and "Ask the match".

A built-in simulator drives an always-live match with id **`demo`**: one ball every 2.5 seconds, looping forever.

| | |
|---|---|
| Frontend | React 19 + TypeScript + Tailwind CSS (Vite) → **Vercel** |
| Backend | Node.js + TypeScript + Express 5 + `ws` WebSockets → **Render** |
| Database | MongoDB (Mongoose) → **MongoDB Atlas** |
| AI | **Groq** (`openai/gpt-oss-20b`) for commentary, Q&A, moderation, innings summaries |
| Scale-out | Optional Redis pub/sub (`REDIS_URL`) |

---

## 1. Run it locally (2 minutes)

You need **Node.js 20+**. Nothing else: without `MONGODB_URI` the server starts a temporary in-memory MongoDB.

```bash
npm install          # installs server + client (npm workspaces)
npm run dev          # server on :4000, client on :5173
```

Open http://localhost:5173. Balls start arriving within 3 seconds.

* Admin login (development only): `admin@krikbuzz.dev` / `admin123`
* To use real AI, copy `server/.env.example` to `server/.env` and set `GROQ_API_KEY`.
* To keep data between restarts, set `MONGODB_URI` in `server/.env`.

### Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Server (nodemon, restarts on changes in `src/` or `.env`) + client (Vite hot reload) |
| `npm run typecheck -w server` | TypeScript check for the server |
| `npm run build` | Production build of both apps |
| `npm run loadtest -w server` | 50 WebSocket clients against `ws://localhost:4000` |
| `npm run loadtest -w server -- wss://YOUR-API 50 30` | Same against a deployed server, for 30 s |

---

## 2. How it works

```
                ┌──────────────── Node server (Render) ─────────────────┐
                │                                                       │
 Simulator ──►  │  1. save ball (seq N) ─► MongoDB                      │
 (every 2.5s)   │  2. publish({type:"ball", seq:N, scoreboard})         │
                │        │                                              │
                │        ▼  (Redis pub/sub if REDIS_URL is set)         │
                │  WebSocket hub ──► every fan of the match (< 1 s)     │
                │                                                       │
                │  3. background: AI commentary → {type:"commentary"}   │
                │                 over finished → score predictions     │
                │                 innings ended → AI summary            │
                └───────────────────────────────────────────────────────┘
                         ▲  REST /api/*        ▲  /ws?matchId=demo&since=N
                         └──── React app (Vercel) ────┘
```

### Key ideas (read these first when debugging)

1. **Balls are the only source of truth.** The scoreboard is never stored. `buildScoreboard(setup, balls)` in [server/src/simulator/matchState.ts](server/src/simulator/matchState.ts) rebuilds it from the balls every time. Overs count legal balls only (wides and no-balls don't).
2. **Every ball has a `seq`.** It goes up by 1 for each ball of the match and never resets, even when the demo match loops into a new "game". The seq comes from an atomic `$inc` on the match document.
3. **Reconnect = "send me everything after seq N".** [server/src/realtime/hub.ts](server/src/realtime/hub.ts) registers the client *before* reading MongoDB and buffers live messages while it replays. Then it flushes the buffer and skips seqs already sent. The client gets no gaps, no duplicates and always in order.
4. **AI never blocks the feed.** The ball goes out first. Commentary follows a moment later as a separate message, from a queue that falls back to template lines if Groq is slow or rate-limited.
5. **AI never invents numbers.** "Ask the match" answers common questions with plain code. Other questions go to Groq with a JSON of facts, and any answer containing a number that is not in the facts is rejected ([server/src/ai/numberGuard.ts](server/src/ai/numberGuard.ts)).

### Folder guide

```
server/src/
  index.ts              start-up: DB → admin seed → HTTP + WS → simulator
  app.ts                Express app, routes, error handler
  config.ts             all environment variables
  models/               Mongoose models: User, Match, Ball, Prediction, ChatMessage
  routes/               auth, matches (+simulate), predictions, chat, ask
  middleware/auth.ts    JWT check (requireAuth) and role check (requireAdmin)
  simulator/
    matchState.ts       ⭐ scoreboard maths (pure function)
    ballGenerator.ts    random but realistic next ball
    simulator.ts        the loop: bowl → save → publish → background jobs
  realtime/
    hub.ts              ⭐ WebSocket server, replay on reconnect
    pubsub.ts           local or Redis fan-out
  services/
    predictionService   locking, scoring after each over, leaderboard
    commentaryWorker    background commentary queue
  ai/
    groq.ts             tiny Groq client (never throws, returns null on failure)
    commentary.ts       one line per ball (+ template fallback)
    moderation.ts       word list + AI moderator
    askMatch.ts         rules → AI → number guard → refusal
    inningsSummary.ts   summary + 3 highlights when an innings ends
client/src/
  hooks/useLiveMatch.ts ⭐ loads data, WebSocket, auto-reconnect with since=lastSeq, offline cache
  components/           LiveScore, BallFeed, Scorecard, PredictionPanel, Leaderboard, ChatPanel, AskPanel, AuthDialog, Tabs
```

---

## 3. API

All bodies are JSON. Authenticated routes need `Authorization: Bearer <token>`. Errors look like `{ "error": "message" }`.

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/health` | | `{ "status": "ok" }` |
| POST | `/api/auth/signup` | | `{email,password,name}` → 201 `{token,user}`. Always creates a **fan**. |
| POST | `/api/auth/login` | | `{email,password}` → `{token,user}` |
| GET | `/api/auth/me` | fan | `{user}` |
| GET | `/api/matches` | | `{matches:[...]}` with current score |
| GET | `/api/matches/:id` | | `{match, scoreboard, recentBalls}` |
| GET | `/api/matches/:id/balls?since=<seq>` | | `{balls:[...]}`: every ball with seq > since, in order |
| POST | `/api/matches/:id/predictions` | fan | `{innings, over, bucket}`: `bucket` is `"0-5"`, `"6-10"` or `"11+"`; `over` is **0-based** (same as `ball.over`). 409 if the over has started or you already predicted it. |
| GET | `/api/matches/:id/predictions/me` | fan | my predictions in the current game |
| GET | `/api/matches/:id/leaderboard` | | `{leaderboard:[{rank,userId,name,points,predictions,exact}]}` |
| GET | `/api/matches/:id/chat` | | last 50 messages |
| POST | `/api/matches/:id/chat` | fan | `{text}` → 201. **429** over 5 msgs / 10 s. **422** if moderation blocks it. |
| POST | `/api/matches/:id/ask` | | `{question}` → `{answer, source}` (`source`: `data`, `ai` or `refused`) |
| POST | `/api/matches/:id/simulate` | **admin** | `{action}`: `"ball"` (default, bowl one ball now), `"start"`, `"stop"` |

### WebSocket: `/ws?matchId=demo&since=<seq>`

Messages from the server (JSON):

| type | When | Fields |
|---|---|---|
| `hello` | on connect | `matchId, since` |
| `ball` | every delivery (replayed ones have `replay: true`) | `seq, matchId, ball, scoreboard?, sentAt?` |
| `scoreboard` | after the replay | `scoreboard` |
| `synced` | replay finished, now live | `lastSeq` |
| `commentary` | AI line ready for a ball | `seq, text` |
| `chat` | new chat message | `message` |
| `over_scored` | an over ended and predictions were scored | `innings, over, runs, bucket` |
| `innings_summary` | innings ended | `innings, summary, highlights[3]` |
| `new_game` | the demo match looped | `game, scoreboard` |

Without `since`, you get every ball bowled from the moment you connect (including one bowled during the handshake). With `since=N`, you first get every ball after N.

### Prediction rules

* You predict the runs bucket for an over **that has not started yet**. The scoreboard's `predictionOpenFor` tells you which one.
* One prediction per fan per over, guaranteed by a unique MongoDB index.
* Locked as soon as the over's first ball is stored. As a second safety net, a prediction saved after the first ball's timestamp scores 0 (`late: true`).
* Scored when the over ends (6 legal balls, or the innings ending early): **10** points for the right bucket, **3** for the bucket next to it, otherwise 0.

---

## 4. Requirements checklist

| Requirement | Where |
|---|---|
| M1 Auth & roles | bcrypt + JWT. The role always comes from the DB on each request. Signup can't create admins. The admin is seeded from env. |
| M2 Sequenced balls, correct scorecard | `Ball` model with unique `(matchId, seq)`; `buildScoreboard` (pure function) |
| M3 Fan-out < 1 s, replay | `hub.ts`; `npm run loadtest` (50 clients, all balls in order) |
| M4 Predictions | `predictionService.ts` (lock, unique index, scoring) |
| M5 Chat | rate limiter + word list + Groq moderator → 422 |
| M6a Commentary | `commentaryWorker.ts` (async, ball data only, number guard) |
| M6b Ask the match | `askMatch.ts` (rules → AI with facts → number guard → refusal) |
| M7 UX | mobile-first, loading/empty/error states, keyboard tabs, labels, live regions, visible focus |
| G1 Redis scale-out | `pubsub.ts`. Run 2 instances with the same `REDIS_URL`, only one with `RUN_SIMULATOR=true`. Tested locally: 25 clients on each of 2 instances got identical balls (2–16 ms), and chat sent to one instance reached clients on both. |
| G2 Innings summary | `inningsSummary.ts`, shown at the top of the commentary feed |
| Bonus | Wicket notifications (browser), PWA with offline scorecard, voice "Ask the match" (Web Speech API) |

---

## 5. Deploy

### a) MongoDB Atlas
Create a free cluster → Database Access: add a user → Network Access: allow `0.0.0.0/0` → copy the connection string (`mongodb+srv://...`).

### b) Groq
https://console.groq.com/keys → create a key.

### c) Backend on Render
Vercel can't host this part: its functions can't keep WebSockets open or run the 24/7 simulator.

1. Push this repo to GitHub.
2. Render → **New → Blueprint** → select the repo (it reads [render.yaml](render.yaml)).
3. Fill in `MONGODB_URI`, `GROQ_API_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CORS_ORIGIN` (your Vercel URL, e.g. `https://krikbuzz.vercel.app`).
4. Check `https://<your-api>.onrender.com/api/health` returns `{"status":"ok"}`.

**Keeping it always live:** Render's free plan sleeps after 15 minutes without traffic, which pauses the simulator. Either use the Starter plan, or add a free uptime monitor (e.g. UptimeRobot) that calls `/api/health` every 5 minutes.

### d) Frontend on Vercel
1. Vercel → **Add New Project** → import the repo.
2. **Root Directory: `client`** (framework: Vite).
3. Environment variable: `VITE_API_URL = https://<your-api>.onrender.com`
4. Deploy.

### e) Optional: 2 instances with Redis (G1)
Create a Redis instance (Render Key Value or Upstash) and set `REDIS_URL` on both services. Only **one** instance keeps `RUN_SIMULATOR=true`. Every ball is published to Redis, and each instance forwards it to its own WebSocket clients.

---

## 6. Environment variables (server)

See [server/.env.example](server/.env.example). The important ones:

| Name | Default | Meaning |
|---|---|---|
| `MONGODB_URI` | (in-memory in dev) | MongoDB connection string. Required in production. |
| `JWT_SECRET` | dev value | Required in production. |
| `GROQ_API_KEY` | empty | Without it, template commentary and rule-based answers are used. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | dev values | Admin account created on start-up. |
| `BALL_INTERVAL_MS` | 2500 | Time between balls. |
| `AI_COMMENTARY_PER_MINUTE` | 8 | Balls per minute that get AI commentary (the rest use templates). |
| `OVERS_PER_INNINGS` | 5 | Short games, so innings summaries and new games come often. |
| `RUN_SIMULATOR` | true | Set `false` on extra instances. |
| `REDIS_URL` | empty | Enables multi-instance fan-out. |
| `CORS_ORIGIN` | `*` | Allowed frontend origin(s). |

## 7. Known limits

* The chat and ask rate limiters live in memory, per instance. With 2 instances a user could get up to 2× the limit.
* **Groq free tier limits:** each model allows only about 100 requests per day and 8,000 tokens per minute. That is far too few for AI commentary on every ball (about 34,000 balls a day). With a free key, only `AI_COMMENTARY_PER_MINUTE` balls get AI commentary (wickets and boundaries first) and the rest get template lines. When Groq returns 429, AI pauses and the template lines and rule-based answers take over. For AI on every ball, use a paid Groq Developer plan and raise `AI_COMMENTARY_PER_MINUTE` to 30.
* `openai/gpt-oss-20b` is a reasoning model: it "thinks" before answering, and that also uses tokens. `groq.ts` adds extra token room and sets `reasoning_effort: "low"` for it, otherwise answers come back empty.
