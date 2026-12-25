# Krikbuzz Live

Mobile-first real-time cricket match centre built with React, TypeScript, Vite, Tailwind CSS, Express, WebSockets (`ws`), SQLite (`node:sqlite`), and optional Redis pub/sub scaling.

## Architecture

- **Frontend (`src/`)**: React + TypeScript + Vite + Tailwind CSS. Auto-detects `GET /api/health` on load (`VITE_DATA_MODE=auto`) and connects to the live backend API and WebSocket hub (`vite.config.ts` proxies `/api` and `/ws` to `http://localhost:8080`). Falls back cleanly to a local browser simulator when no backend is reachable.
- **Backend (`server/src/`)**:
  - Express REST API (`server/src/app.ts`) implementing every required contract route.
  - WebSocket hub (`server/src/wsHub.ts`) at `/ws?matchId=<id>&since=<seq>` with ordered catch-up replay and buffered live handoff so reconnecting fans never miss or duplicate a delivery.
  - SQLite persistence (`server/src/db.ts`, WAL mode) for users, matches, sequenced balls, predictions (UNIQUE constraint per user/match/innings/over), chat messages, and innings summaries.
  - Always-live `demo` ball simulator (`server/src/simulator.ts`) emitting at least one ball every 3 seconds (`BALL_INTERVAL_MS=2800`) and looping cleanly.
  - Auth & role enforcement (`server/src/auth.ts`): `scrypt` password hashing with random salt + HS256 JWT Bearer auth. Signup always creates `fan`; `POST /api/matches/:id/simulate` strictly enforces `admin`.
  - AI layer (`server/src/ai.ts`): supports Gemini, Groq, and OpenRouter (configured via env) with numeric grounding verification and deterministic fallbacks so commentary never blocks the live feed and Q&A never invents stats.
  - Redis pub/sub bus (`server/src/pubsub.ts`): scales WebSocket fan-out across 2+ backend instances when `REDIS_URL` is configured (see `docker-compose.yml` and `deploy/nginx.conf`).

## Required API contract

- `GET /api/health` -> `{ "status": "ok" }`
- `GET /api/auth/me` (authenticated) -> `{ "user" }`
- `POST /api/auth/signup` `{ email, password, name }` -> `{ "token", "user" }`
- `POST /api/auth/login` `{ email, password }` -> `{ "token", "user" }`
- `GET /api/matches` and `GET /api/matches/:id`
- `GET /api/matches/:id/balls?since=<seq>` -> `{ "balls": [...] }`
- `WS /ws?matchId=<id>&since=<seq>` -> JSON `{ "type": "ball", "seq": <int>, ... }`
- `POST /api/matches/:id/predictions` `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`)
- `GET /api/matches/:id/predictions` (authenticated, user history)
- `GET /api/matches/:id/leaderboard`
- `GET /api/matches/:id/chat` (history)
- `POST /api/matches/:id/chat` `{ text }` (rate limit: 5 msgs / 10s -> HTTP 429; moderation -> HTTP 422)
- `POST /api/matches/:id/ask` `{ question }` -> `{ "answer": "...", "grounded": true, "refused": boolean }`
- `GET /api/matches/:id/summaries` (G2: 3-highlight innings summaries)
- `POST /api/matches/:id/simulate` (admin only -> 401/403 enforced)

## Run locally

Requires Node.js 22.5+ (uses built-in `node:sqlite`). Tested on Node v26.

```bash
npm install

# Terminal 1: backend API + WebSocket hub + demo simulator (http://localhost:8080)
npm run dev:server

# Terminal 2: frontend dev server (http://localhost:5173, proxies /api and /ws)
npm run dev
```

Default seeded admin account (override with `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` before deploying):
- Email: `admin@krikbuzz.local`
- Password: `admin123`

## Scale across 2 WebSocket instances with Redis (G1)

```bash
docker compose up --build
```

Spins up `redis`, `api-1` (running the simulator), `api-2` (subscribed via Redis pub/sub), and `nginx` load-balancing HTTP and `/ws` on port `8080`.

## Walkthrough notes

1. **How a reconnecting fan gets missed balls**: The client stores `lastSeq` and reconnects to `/ws?matchId=<id>&since=<lastSeq>`. The hub marks the client `replaying = true`, buffers any live balls arriving during replay, streams every persisted ball with `seq > lastSeq` in ascending order, flushes buffered balls strictly greater than the last sent `seq`, and emits `replay_complete`.
2. **How AI is prevented from inventing stats**: Commentary and Q&A receive only a structured JSON snapshot computed directly from persisted deliveries. Every numeric token in an LLM reply is validated against allowed snapshot numbers (`isGroundedText`). Any ungrounded reply or provider failure falls back to the deterministic engine, and out-of-scope questions are refused explicitly. Commentary runs asynchronously after the live ball is published so it never blocks delivery.
3. **What breaks first at 100,000 fans**: Single-node WebSocket fan-out CPU/RAM and SQLite single-writer lock contention, followed by per-client JSON serialization and OS file descriptors. Production mitigation: stateless horizontal WS nodes behind Redis pub/sub (or Kafka/NATS), Postgres for durable writes with read replicas, pre-serialized broadcast payloads once per ball instead of per socket, edge CDN caching for `/balls` replay catch-up, and distributed Redis-backed rate limiting.

## Tests and build

```bash
npm run typecheck
npm test
npm run build
```

## Pre-launch checklist

- [x] Favicon and PWA icons added (`public/favicon.svg`, `favicon-32x32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`)
- [x] No "Made with AI" tag
- [x] Privacy Policy page (`/privacy`)
- [x] Terms and Conditions page (`/terms`)
- [x] Full backend API, WebSocket hub (single-serialize broadcast), SQLite WAL storage (`busy_timeout`), Redis pub/sub + distributed rate limiting, simulator, and contract tests
- [x] Multi-stage `Dockerfile`, `docker-compose.yml` (2 WS hubs + Redis + nginx), and GitHub Actions CI workflow (`.github/workflows/ci.yml`)
- [ ] Connect a custom domain in hosting DNS and set `VITE_SITE_URL` / `VITE_SUPPORT_EMAIL`
- [ ] Set production `JWT_SECRET`, `ADMIN_PASSWORD`, `CORS_ORIGIN`, and LLM API key in environment
