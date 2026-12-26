# Krikbuzz Live

Mobile-first real-time cricket match centre built with React, TypeScript, Vite, Tailwind CSS, Three.js / React Three Fiber, Express, WebSockets (`ws`), SQLite (`node:sqlite`), and optional Redis pub/sub scaling.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for system diagrams, replay sequence flow, ER data model, AI grounding pipeline, and scaling trade-offs.

## Feature status

| Requirement | Status | Notes |
| --- | --- | --- |
| **M1** Auth and roles (`fan`, `admin`) | Implemented | `scrypt` hashing, HS256 JWT Bearer auth, `GET /api/auth/me`, server-enforced roles |
| **M2** Live feed & accurate scorecard | Implemented | SQLite WAL persistence, `seq` ordering, legal-ball overs, run rate, extras, FOW |
| **M3** Realtime WS fan-out & replay | Implemented | Tested with 50 concurrent WS clients (< 1s) and ordered missed-ball replay |
| **M4** Predictions & leaderboard | Implemented | Over locking, DB `UNIQUE` constraint, 10/3/0 scoring, realtime leaderboard updates |
| **M5** Fan chat, rate limit & moderation | Implemented | Realtime broadcast, 5 msgs / 10s (HTTP 429), moderation block (HTTP 422) |
| **M6** AI commentary & Ask the Match | Implemented (env key for LLM) | Async non-blocking commentary and grounded Q&A with `isGroundedText` guard; runs deterministic fallback when no LLM API key is set |
| **M7** Responsive mobile UI & a11y | Implemented | Mobile tabs, desktop 2-column desk, loading/empty/error states, ARIA & focus basics |
| **G1** 2-instance Redis pub/sub | Implemented | `PubSubBus` + Redis sorted-set rate limiting + `docker-compose.yml` + `deploy/nginx.conf` |
| **G2** 3-highlight innings summary | Implemented | Generated and stored on innings completion, verified by contract tests |
| **Bonus:** Wicket notifications | Implemented (in-tab) | Browser `Notification` API with opt-in toggle (not background VAPID Web Push when tab is closed) |
| **Bonus:** Offline PWA scorecard | Implemented | `manifest.webmanifest`, SVG/PNG icons, `sw.js` (production build), `localStorage` cache |
| **Bonus:** Voice "Ask the Match" | Implemented | Web Speech API mic toggle with unsupported-browser fallback |

## Features

- **Live scoreboard and feed**: dark sports-broadcasting interface (`#151515` charcoal, `#1C1C1C` card surfaces, `#FF7939` warm orange accents, `#F5F5F2` off-white text) with oversized `tabular-nums` scores, runs, wickets, overs (legal balls only), extras, current and required run rates, batter/bowler figures, fall of wickets, `OverRunsChart` (runs per over with wicket dots), restrained animations (`prefers-reduced-motion` aware), and sequenced ball-by-ball commentary.
- **3D cricket stadium login experience**: full-screen (`100vw x 100vh`) lazy-loaded Three.js + React Three Fiber stadium scene behind `/login` and `/signup` featuring procedural turf and 22-yard pitch textures, 1,560 `InstancedMesh` animated spectators, 4 floodlight towers, articulated 3D players playing a seamless 7.6s bowling/cover-drive/fielding loop, warm orange glassmorphism login panel (`rgba(21,21,21,0.2)`, `blur(6px)`, `max-w-[380px]`), password visibility toggle, and guest **`Continue as Fan`** entry.
- **Reliable realtime replay**: WebSocket hub at `/ws?matchId=<id>&since=<seq>` replays missed deliveries in exact order while buffering live frames, deduplicating by `seq`, and handling `match_reset` when the `demo` match loops.
- **Auth and roles**: `scrypt` password hashing with random salt, HS256 JWT Bearer auth, `GET /api/auth/me` session verification on load, server-side `fan` / `admin` role enforcement, and a startup guard that rejects the default `JWT_SECRET` when `NODE_ENV=production`.
- **Over predictions and leaderboard**: pick `0-5`, `6-10`, or `11+` before an over starts. Locked when the over begins, enforced as one prediction per fan per over via a database `UNIQUE` constraint, scored on over completion (`10` exact, `3` adjacent, `0` miss), and pushed to the leaderboard.
- **Fan chat**: realtime match chat with a sliding-window rate limit (5 messages per 10 seconds, HTTP 429 with `Retry-After`) backed by Redis when configured (local fallback otherwise), plus moderation rejection (HTTP 422).
- **Grounded AI features**: asynchronous one-line commentary per ball (never blocking the live feed), "Ask the Match" Q&A with strict numeric grounding validation (`isGroundedText`) and explicit refusals for out-of-scope questions, and 3-highlight innings summaries (G2). Supports Gemini, Groq, and OpenRouter with deterministic fallbacks.
- **PWA and product quality**: responsive mobile tabs and desktop two-column desk, SVG and PNG icons (`favicon.svg`, `favicon-32x32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`), service worker app-shell caching, offline scorecard/commentary/summary cache in `localStorage`, optional browser wicket notifications, optional Web Speech voice input for "Ask the Match", plus `/privacy` and `/terms` pages.

## Project structure

```text
.
├── .github/workflows/ci.yml   # GitHub Actions: typecheck, test, and build
├── deploy/nginx.conf          # Reverse proxy and WebSocket load balancer config (G1)
├── docker-compose.yml         # 2 API/WS instances + Redis + nginx
├── Dockerfile                 # Multi-stage production build (serves dist/ + API + /ws)
├── index.html                 # HTML entry with favicon, manifest, and Open Graph tags
├── public/                    # SVG/PNG icons, manifest.webmanifest, sw.js
├── server/src/
│   ├── ai.ts                  # LLM client, numeric grounding guard, moderation, summaries
│   ├── app.ts                 # Express REST API, asyncHandler, security headers, SPA fallback
│   ├── auth.ts                # scrypt hashing, HS256 JWT helpers, role middleware
│   ├── config.ts              # Environment configuration loader
│   ├── cricketMath.ts         # Score, overs, run rate, and prediction scoring helpers
│   ├── db.ts                  # SQLite (node:sqlite) WAL storage with busy_timeout
│   ├── index.ts               # Server bootstrap and graceful shutdown
│   ├── pubsub.ts              # Redis pub/sub bus and distributed rate limiting (G1)
│   ├── simulator.ts           # Always-live demo match ball simulator
│   ├── types.ts               # Shared backend contract types
│   ├── wsHub.ts               # WebSocket hub with ordered replay and single-serialize broadcast
│   └── __tests__/contract.test.ts
├── src/                       # React + TypeScript frontend (dark broadcast UI, auto-connects or local demo)
│   ├── components/
│   │   ├── OverRunsChart.tsx  # Live runs-per-over bar chart with wicket indicators
│   │   └── three/             # Lazy-loaded Three.js / React Three Fiber 3D stadium login scene
│   │       ├── CricketBackgroundCanvas.tsx
│   │       ├── CricketPlayers.tsx
│   │       ├── CricketStadiumScene.tsx
│   │       └── textures.ts
│   └── pages/AuthPage.tsx     # Full-screen 3D login/signup with glass panel & Continue as Fan
├── tsconfig.server.json       # Backend TypeScript build config
└── vite.config.ts             # Vite config with /api and /ws dev proxy to :8080
```

## API and WebSocket contract

| Method & Path | Auth | Notes |
| --- | --- | --- |
| `GET /api/health` | Public | Returns `{ "status": "ok" }` (includes `X-Instance-Id` response header) |
| `GET /api/status` | Public | Returns `{ instanceId, pubsubMode, connectedClients, simulatorEnabled, llmProvider }` |
| `GET /api/auth/me` | Bearer | Returns `{ "user" }` for active session validation |
| `POST /api/auth/signup` | Public | `{ email, password, name }` -> `{ token, user }` (always assigns `fan`) |
| `POST /api/auth/login` | Public | `{ email, password }` -> `{ token, user }` |
| `GET /api/matches` | Public | Returns `{ "matches": [...] }` |
| `GET /api/matches/:id` | Public | Returns `{ "match": {...} }` or 404 |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Returns `{ "balls": [...] }` after `seq` in ascending order |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Streams missed `"type": "ball"` frames in order, `replay_complete`, then live updates |
| `GET /api/matches/:id/predictions` | Bearer | Returns current user's prediction history |
| `POST /api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`); 409 if locked or duplicate |
| `GET /api/matches/:id/leaderboard` | Public | Returns `{ "leaderboard": [...] }` |
| `GET /api/matches/:id/chat` | Public | Returns recent chat history (up to 100 messages) |
| `POST /api/matches/:id/chat` | Bearer | `{ text }`; 429 on rate limit (5 / 10s), 422 on moderation block |
| `POST /api/matches/:id/ask` | Public | `{ question }` -> `{ answer, grounded, refused, dataPointsUsed }` |
| `GET /api/matches/:id/summaries` | Public | Returns completed innings summaries with 3 grounded highlights (G2) |
| `POST /api/matches/:id/simulate` | Admin | Triggers the next `demo` ball (401 unauthenticated, 403 for `fan`) |

## Run locally

Requires Node.js 22.5+ (uses built-in `node:sqlite`). Verified on Node v26.

```bash
npm install

# Terminal 1: backend API + WebSocket hub + demo simulator (http://localhost:8080)
npm run dev:server

# Terminal 2: frontend dev server (http://localhost:5173, proxies /api and /ws)
npm run dev
```

## Test logins

Seeded automatically on startup for local testing (override via `.env` before deploying publicly):

| Role | Email | Password | Capabilities |
| --- | --- | --- | --- |
| `admin` | `admin@krikbuzz.local` | `admin123` | Predictions, fan chat, Ask the Match, and `POST /api/matches/:id/simulate` |
| `fan` | `fan@krikbuzz.local` | `fan123` | Predictions, fan chat, Ask the Match (gets HTTP 403 on `/simulate`) |

You can also create new `fan` accounts at `/signup`. Set `SEED_DEMO_FAN=false` in production if you do not want the demo fan account seeded.

## Run in Docker

### Single container (frontend + backend + WebSocket)

```bash
docker build -t krikbuzz-live .
docker run --rm -p 8080:8080 \
  -e JWT_SECRET="replace-with-a-long-random-secret" \
  -e ADMIN_PASSWORD="replace-with-a-strong-password" \
  -e CORS_ORIGIN="http://localhost:8080" \
  krikbuzz-live
```

### Scaled across 2 WebSocket instances with Redis (G1)

```bash
JWT_SECRET="replace-with-a-long-random-secret" docker compose up --build
```

Spins up `redis`, `api-1` (running the simulator), `api-2` (subscribed via Redis pub/sub), and `nginx` load-balancing HTTP and `/ws` on port `8080`. Both instances share chat rate limits via Redis sorted sets and open SQLite with WAL mode and `busy_timeout = 5000`.

## Environment variables

Copy `.env.example` to `.env` to configure local or production settings:

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | empty | Frontend API origin (empty uses same-origin or Vite proxy) |
| `VITE_WS_URL` | empty | Optional explicit WebSocket origin |
| `VITE_DATA_MODE` | `auto` | `auto` (probe `/api/health`, fallback to local demo), `api`, or `mock` |
| `VITE_SITE_URL` | placeholder | Custom domain URL for production |
| `VITE_SUPPORT_EMAIL` | placeholder | Contact address shown on Privacy Policy and Terms pages |
| `PORT` / `HOST` | `8080` / `0.0.0.0` | Backend bind address |
| `CORS_ORIGIN` | `localhost:5173,5174` | Allowed CORS origins (`*` to allow all) |
| `JWT_SECRET` | dev fallback | HS256 signing secret (required to be changed when `NODE_ENV=production`) |
| `JWT_EXPIRES_IN_SECONDS` | `604800` | JWT lifetime (7 days) |
| `DB_PATH` | `./data/krikbuzz.db` | SQLite database file path |
| `SERVE_STATIC` | `true` | Serve built `dist/` frontend bundle with SPA fallback when present |
| `REDIS_URL` | empty | Enables Redis pub/sub fan-out and distributed chat rate limiting (G1) |
| `BALL_INTERVAL_MS` | `2800` | Demo simulator cadence (ms) |
| `ENABLE_SIMULATOR` | `true` | Toggle the background `demo` simulator per instance |
| `DEMO_OVERS_LIMIT` | `5` | Overs per innings in the looping `demo` match |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | seeded dev values | Initial admin account seeded on startup |
| `SEED_DEMO_FAN` / `DEMO_FAN_EMAIL` / `DEMO_FAN_PASSWORD` | `true` / `fan@krikbuzz.local` / `fan123` | Optional seeded test fan account |
| `GEMINI_API_KEY` / `GROQ_API_KEY` / `OPENROUTER_API_KEY` | empty | Optional LLM keys for commentary, moderation, Q&A, and summaries |

## Tests, CI, and build

GitHub Actions (`.github/workflows/ci.yml`) runs these checks on every push and pull request to `main`:

```bash
npm run typecheck   # Type-checks frontend and backend
npm test            # Runs 5 test files (28 tests), including 50-client WS fan-out < 1s & 2-instance hub test
npm run build       # Builds dist/ (Vite) and dist-server/ (TypeScript)
```

Test coverage highlights:
- `src/lib/__tests__/cricketMath.test.ts`: overs (legal balls only), extras, batter/bowler stats, `seq` replay deduplication, prediction scoring (`10`/`3`/`0`).
- `src/lib/__tests__/mockService.test.ts`: local demo role checks, prediction lock/duplicate rules, chat 422/429, and grounded Q&A refusal.
- `server/src/__tests__/contract.test.ts`: health and security headers, malformed JSON 400, signup/login/`/api/auth/me`, admin-only simulate (401/403/201), `/api/matches/:id`, replay ordering, 50 concurrent WebSocket clients receiving live balls under 1s, prediction lock/no-double/leaderboard scoring, chat 422 moderation and 429 rate limit, `isGroundedText` number guard, async commentary persistence, and G2 3-highlight innings summaries.
- `server/src/__tests__/scaling.test.ts`: verifies `X-Instance-Id`, `GET /api/status` without altering `/api/health`, and cross-instance fan-out from `hub-1` to a client connected only to `hub-2` within 1s (G1).
- `src/lib/__tests__/ballAnimation.test.ts`: verifies outcome-to-animation specs (`DOT BALL`, `1 RUN`, `2 RUNS`, `3 RUNS`, `FOUR!`, `SIX!`, `WICKET!`, `WIDE BALL`, `NO BALL`).

## Walkthrough notes

1. **How a reconnecting fan gets missed balls**: The client tracks `lastSeq` and connects to `/ws?matchId=<id>&since=<lastSeq>`. The hub sets `replaying = true`, buffers any live events arriving during replay, streams every persisted ball with `seq > lastSeq` in ascending order, flushes buffered balls strictly greater than the highest sent `seq`, and sends `replay_complete`.
2. **How AI is prevented from inventing stats**: Commentary, Q&A, and innings summaries receive only a structured JSON snapshot computed directly from persisted deliveries. `isGroundedText` checks every numeric token in an LLM reply against allowed snapshot values. Any ungrounded reply or provider failure falls back to the deterministic engine, and out-of-scope questions are refused explicitly. Ball commentary runs asynchronously after the live ball is published so it never blocks delivery.
3. **What breaks first at 100,000 fans**: Single-node WebSocket fan-out CPU/RAM, SQLite single-writer contention, and OS file descriptors. Single-serialize broadcasting (`serializeHubEvent` once per match event) and Redis-backed pub/sub + rate limiting are already implemented. At 100k scale, move durable writes to Postgres with read replicas, run stateless horizontal WS nodes behind Redis/NATS/Kafka, and put `/api/matches/:id/balls` catch-up reads behind an edge CDN cache.

## AI usage log

This project uses AI in two places:

### 1. Development assistance
- **Tool:** Antigravity (Google DeepMind coding assistant).
- **Used for:** Scaffolding the React/TypeScript frontend (including the dark broadcast UI, `OverRunsChart`, and lazy-loaded Three.js / React Three Fiber 3D stadium login scene with procedural textures and articulated player rigs), Express/WebSocket/SQLite backend, pure-Node PNG icon generator, `Dockerfile`, GitHub Actions CI workflow, unit/contract tests, and `ARCHITECTURE.md` / `README.md` documentation.
- **Verification:** All generated code was checked with `npm run typecheck`, `npm test` (21/21 passing including 50-client WebSocket fan-out under 1s), `npm run build` (both `dist/` with code-split Three.js chunk and `dist-server/`), secret scans across git history, and manual source audits.

### 2. Runtime AI integrations (`server/src/ai.ts`)
- **Providers supported:** Gemini (`GEMINI_API_KEY`), Groq (`GROQ_API_KEY`), and OpenRouter (`OPENROUTER_API_KEY`).
- **Ball commentary (M6a):** Called asynchronously after each live delivery is persisted and broadcast. Only the JSON ball fields are passed. Outputs are checked by `isGroundedText` before saving; timeouts or ungrounded numbers fall back to the deterministic fact-only template.
- **Chat moderation (M5):** Runs a fast deterministic abuse filter first, then optional LLM classification (`ALLOW` / `BLOCK: <reason>`). Blocked messages return HTTP 422 and are never stored or broadcast.
- **Ask the Match (M6b):** Builds a structured JSON snapshot directly from stored deliveries. Prompts prohibit outside facts and instruct `REFUSE:` for unanswerable questions. Every number in an LLM reply is validated against snapshot values; failures fall back to deterministic query logic.
- **Innings summaries (G2):** Generates 3 factual highlights when an innings completes, optionally polished by the configured LLM with `isGroundedText` validation and deterministic fallback.

## Pre-launch checklist

- [x] Dark sports-broadcasting theme (`#151515` charcoal, `#FF7939` warm orange), `OverRunsChart`, and warm-orange PWA icon set (`sw.js` v5)
- [x] Full-screen lazy-loaded 3D cricket stadium login experience with glassmorphism card and guest `Continue as Fan` entry
- [x] No "Made with AI" tag
- [x] Privacy Policy page (`/privacy`)
- [x] Terms and Conditions page (`/terms`)
- [x] `ARCHITECTURE.md` with system diagram, replay sequence, ER data model, and trade-offs
- [x] `README.md` with setup, `.env.example`, test logins, feature status, and AI usage log
- [x] Full backend API, WebSocket hub (single-serialize broadcast), SQLite WAL storage (`busy_timeout`), Redis pub/sub + distributed rate limiting, simulator, and contract tests
- [x] Multi-stage `Dockerfile`, `docker-compose.yml` (2 WS hubs + Redis + nginx), and GitHub Actions CI workflow (`.github/workflows/ci.yml`)
- [ ] Verify repository visibility is set to **Public** on GitHub
- [ ] Deploy publicly, test live link in an incognito window, and connect a custom domain (`VITE_SITE_URL` / `VITE_SUPPORT_EMAIL`)
- [ ] Set production `JWT_SECRET`, `ADMIN_PASSWORD`, `CORS_ORIGIN`, `SEED_DEMO_FAN=false`, and an LLM API key in the host environment
