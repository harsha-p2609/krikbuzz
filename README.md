# Krikbuzz Live

**Live Demo:** https://krikbuzz-o3lz.onrender.com *(single-service Render deployment serving the frontend, REST API, WebSockets, MongoDB Atlas, Groq `qwen/qwen3.8-27b`, and the always-live `demo` simulator; free-tier instances may take ~30–60s to wake after inactivity)*

Mobile-first real-time cricket match centre built with React, TypeScript, Vite, Tailwind CSS, Three.js / React Three Fiber, Express, WebSockets (`ws`), MongoDB (`mongodb` driver with zero-config SQLite fallback via `node:sqlite`), and optional Redis pub/sub scaling.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for system diagrams, replay sequence flow, ER data model, AI grounding pipeline, and scaling trade-offs.

## Feature status

| Requirement | Status | Notes |
| --- | --- | --- |
| **M1** Auth and roles (`fan`, `admin`) | Implemented | `scrypt` hashing, HS256 JWT Bearer auth, `GET /api/auth/me`, server-enforced roles |
| **M2** Live feed & accurate scorecard | Implemented | MongoDB (Atlas/local/Docker) or SQLite fallback persistence, atomic `seq` ordering, legal-ball overs, run rate, extras, FOW |
| **M3** Realtime WS fan-out & replay | Implemented | Tested with 50 concurrent WS clients (< 1s; **240 ms max** live on MongoDB Atlas) and ordered missed-ball replay |
| **M4** Predictions & leaderboard | Implemented | Over locking, DB `UNIQUE` constraint, 10/3/0 scoring, realtime leaderboard and personal prediction status updates |
| **M5** Fan chat, rate limit & moderation | Implemented | Fan Chat 2.0: realtime broadcast, ball-event cards, persistent reactions, moment replies, Crowd Pulse, 5 msgs / 10s (HTTP 429), moderation block (HTTP 422) |
| **M6** AI commentary & Ask the Match | Implemented (env key for LLM) | Async non-blocking commentary and grounded Q&A with `isGroundedText` guard; runs deterministic fallback when no LLM API key is set |
| **M7** Responsive mobile UI & a11y | Implemented | Mobile tabs, desktop 2-column desk, loading/empty/error states, ARIA & focus basics |
| **G1** 2-instance Redis pub/sub | Implemented | `PubSubBus` + Redis sorted-set rate limiting + `docker-compose.yml` + `deploy/nginx.conf` |
| **G2** 3-highlight innings summary | Implemented | Generated and stored on innings completion, verified by contract tests |
| **Extra:** Live Ball Delivery Animation | Implemented | Outcome-synced flight/bounce trajectory, broadcast result overlays (`DOT BALL`, `1 RUN`, `FOUR!`, `SIX!`, `WICKET!`, `WIDE BALL`, `NO BALL`), Replay, Motion toggle |
| **Extra:** Real-Time Cricket Matches | Implemented (env key for API) | Strictly isolated CricketData.org / CricAPI feed (`Live Now`, `Upcoming`, `Recently Completed`) with caching and zero fake matches when unconfigured; `demo` pinned at top of `/` |
| **Extra:** Tab-isolated auth sessions | Implemented | Per-tab `sessionStorage` for JWT and user profile so two accounts can be tested side by side without refresh overwrites |
| **Bonus:** Wicket notifications | Implemented (in-tab) | Browser `Notification` API with opt-in toggle (not background VAPID Web Push when tab is closed) |
| **Bonus:** Offline PWA scorecard | Implemented | `manifest.webmanifest`, SVG/PNG icons, `sw.js` (production build), `localStorage` cache |
| **Bonus:** Voice "Ask the Match" | Implemented | Web Speech API mic toggle with unsupported-browser fallback |

## Features

- **Live scoreboard and feed**: dark sports-broadcasting interface (`#151515` charcoal, `#1C1C1C` card surfaces, `#FF7939` warm orange accents, `#F5F5F2` off-white text) with oversized `tabular-nums` scores, runs, wickets, overs (legal balls only), extras, current and required run rates, batter/bowler figures, fall of wickets, `OverRunsChart` (runs per over with wicket dots), restrained animations (`prefers-reduced-motion` aware), and sequenced ball-by-ball commentary.
- **Live ball delivery animation**: `LiveBallVisualizer` animates each incoming WebSocket delivery from bowler to batsman with trajectory, bounce, shadow, and prominent broadcast result overlays (`DOT BALL`, `1 RUN`, `2 RUNS`, `3 RUNS`, `FOUR!`, `SIX!`, `WICKET!`, `WIDE BALL`, `NO BALL`). Deduplicates across reconnect/replay, provides a Replay button for the full delivery and result animation, and respects a Motion toggle plus `prefers-reduced-motion`.
- **3D cricket stadium login experience**: full-screen (`100vw x 100vh`) lazy-loaded Three.js + React Three Fiber stadium scene behind `/login` and `/signup` featuring procedural turf and 22-yard pitch textures, 1,560 `InstancedMesh` animated spectators, 4 floodlight towers, articulated 3D players playing a seamless 7.6s bowling/cover-drive/fielding loop, warm orange glassmorphism login panel (`rgba(21,21,21,0.2)`, `blur(6px)`, `max-w-[380px]`), password visibility toggle, and guest **`Continue as Fan`** entry.
- **Real-time cricket matches (isolated from `demo`)**: optional backend integration with CricketData.org / CricAPI (`CRICKET_API_KEY`) fetches and normalizes live, upcoming, and completed fixtures into `/api/real-matches` and `/real-matches/:id` (45s auto-refresh for live matches only). Competition filters (`All`, `International`, `IPL`, `T20 Leagues`, `Domestic`, `Other`), single-flight deduplication, response caching, strict team-name innings matching, and zero fabricated real matches when the key is missing or rate-limited. The simulated `demo` match stays pinned at the top of `/` and is never mixed with real provider data (returns HTTP 404 from `/api/real-matches/demo`).
- **Reliable realtime replay**: WebSocket hub at `/ws?matchId=<id>&since=<seq>` replays missed deliveries in exact order while buffering live frames, deduplicating by `seq`, and handling `match_reset` when the `demo` match loops.
- **Auth, roles, and tab-isolated sessions**: `scrypt` password hashing with random salt, HS256 JWT Bearer auth, `GET /api/auth/me` session verification on load, server-side `fan` / `admin` role enforcement, and a startup guard that rejects the default `JWT_SECRET` when `NODE_ENV=production`. Auth tokens and user state are stored in `window.sessionStorage` (while clearing legacy `localStorage` auth keys), so opening two separate browser tabs lets you stay signed into two different accounts simultaneously across refreshes. Note that browser "Duplicate Tab" clones `sessionStorage`; open a fresh tab when testing two accounts.
- **Over predictions and leaderboard**: pick `0-5`, `6-10`, or `11+` before an over starts. Locked when the over begins, enforced as one prediction per fan per over via a database `UNIQUE` constraint, scored on over completion (`10` exact, `3` adjacent, `0` miss), and pushed to the leaderboard.
- **Fan Chat 2.0**: isolated dark stadium chat panel (`#111111` / `#1B1B1B` / `#FF7438`) with a ball-aware live timeline (deduplicated `FOUR!`, `SIX!`, `WICKET!`, `WIDE BALL`, `NO BALL`, `DOT BALL`, and `INNINGS BREAK` cards keyed by `ball-${seq}` / `summary-${innings}`), persistent toggleable crowd reactions (`POST /api/matches/:id/chat/:messageId/reactions`), compact match-moment replies (`replyTo`), real match-scoped WebSocket viewer count (`presence`), transparent `Crowd Pulse` activity indicator (`messages * 2 + reactions` in the last 60s), consecutive sender grouping, multiline composer (`Enter` to send, `Shift + Enter` for newline, 280-char counter), smart scrolling with a `New messages` pill, sliding-window rate limit (5 messages per 10 seconds, HTTP 429 with `Retry-After`), and moderation block (HTTP 422) with friendly inline notices.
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
│   ├── auth.ts                # scrypt hashing, HS256 JWT helpers, async role middleware
│   ├── config.ts              # Environment configuration loader
│   ├── createDatabase.ts      # Picks MongoDB when MONGODB_URI is set, else SQLite fallback
│   ├── cricketMath.ts         # Score, overs, run rate, and prediction scoring helpers
│   ├── db.ts                  # SQLite (node:sqlite) fallback storage implementing IKrikbuzzDatabase
│   ├── dbTypes.ts             # Shared async IKrikbuzzDatabase interface & DuplicateEntryError
│   ├── index.ts               # Server bootstrap and graceful shutdown
│   ├── mongoDb.ts             # MongoDB storage (Atlas/local/Docker), indexes, atomic counters
│   ├── pubsub.ts              # Redis pub/sub bus and distributed rate limiting (G1)
│   ├── realCricketService.ts  # CricketData.org / CricAPI client, normalizer, cache (isolated from demo)
│   ├── simulator.ts           # Always-live demo match ball simulator
│   ├── types.ts               # Shared backend contract types
│   ├── wsHub.ts               # WebSocket hub with replay, single-serialize fan-out, chat_reaction, presence
│   └── __tests__/
│       ├── contract.test.ts   # REST, WS 50-client fan-out, chat reactions/replies, AI grounding, G2
│       ├── mongoDb.test.ts    # MongoDB integration tests (runs when TEST_MONGODB_URI is set, incl. CI)
│       ├── realCricket.test.ts# Real-provider parsing, isolation from demo, caching, 429 handling
│       └── scaling.test.ts    # Multi-instance X-Instance-Id, /api/status, cross-hub fan-out (G1)
├── src/                       # React + TypeScript frontend (dark broadcast UI, auto-connects or local demo)
│   ├── components/
│   │   ├── FanChatPanel.tsx   # Fan Chat 2.0 timeline, reactions, replies, Crowd Pulse, composer
│   │   ├── LiveBallVisualizer.tsx # Outcome-synced ball trajectory and broadcast result overlays
│   │   ├── OverRunsChart.tsx  # Live runs-per-over bar chart with wicket indicators
│   │   ├── RealMatchCard.tsx  # Real-time fixture card with strict team-name innings matching
│   │   └── three/             # Lazy-loaded Three.js / React Three Fiber 3D stadium login scene
│   │       ├── CricketBackgroundCanvas.tsx
│   │       ├── CricketPlayers.tsx
│   │       ├── CricketStadiumScene.tsx
│   │       └── textures.ts
│   ├── lib/
│   │   ├── ballAnimation.ts   # Delivery outcome-to-animation specs
│   │   ├── fanChat.ts         # Deduplicated chat/event timeline builder, grouping, Crowd Pulse
│   │   ├── storage.ts         # Per-tab sessionStorage auth + localStorage offline cache/prefs
│   │   └── __tests__/
│   │       ├── ballAnimation.test.ts
│   │       ├── cricketMath.test.ts
│   │       ├── fanChat.test.ts
│   │       └── mockService.test.ts
│   └── pages/
│       ├── AuthPage.tsx       # Full-screen 3D login/signup with glass panel & Continue as Fan
│       ├── MatchesPage.tsx    # Demo Match pinned at top + Live/Upcoming/Completed real fixtures
│       └── RealMatchDetailPage.tsx # Isolated real-match scorecard, status, and live auto-refresh
├── tsconfig.server.json       # Backend TypeScript build config
└── vite.config.ts             # Vite config with /api and /ws dev proxy to :8080
```

## API and WebSocket contract

| Method & Path | Auth | Notes |
| --- | --- | --- |
| `GET /api/health` | Public | Returns `{ "status": "ok" }` (includes `X-Instance-Id` response header) |
| `GET /api/status` | Public | Returns `{ instanceId, dbDriver, pubsubMode, connectedClients, simulatorEnabled, llmProvider }` |
| `GET /api/auth/me` | Bearer | Returns `{ "user" }` for active session validation |
| `POST /api/auth/signup` | Public | `{ email, password, name }` -> `{ token, user }` (always assigns `fan`) |
| `POST /api/auth/login` | Public | `{ email, password }` -> `{ token, user }` |
| `GET /api/matches` | Public | Returns `{ "matches": [...] }` (`demo` match contract) |
| `GET /api/matches/:id` | Public | Returns `{ "match": {...} }` or 404 |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Returns `{ "balls": [...] }` after `seq` in ascending order |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Streams missed `"type": "ball"` frames in order, `replay_complete`, then live `ball`, `commentary`, `chat`, `chat_reaction`, `presence`, `leaderboard`, `innings_summary`, and `match_reset` frames |
| `GET /api/matches/:id/predictions` | Bearer | Returns current user's prediction history |
| `POST /api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`); 409 if locked or duplicate |
| `GET /api/matches/:id/leaderboard` | Public | Returns `{ "leaderboard": [...] }` |
| `GET /api/matches/:id/chat` | Public | Returns recent chat history (up to 100 messages with persisted reactions and `replyTo`) |
| `POST /api/matches/:id/chat` | Bearer | `{ text, replyTo? }`; 429 on rate limit (5 / 10s), 422 on moderation block |
| `POST /api/matches/:id/chat/:messageId/reactions` | Bearer | `{ emoji }` (`❤️`, `🔥`, `👏`, `🏏`, `😂`); toggles the user's reaction and broadcasts `chat_reaction` |
| `POST /api/matches/:id/ask` | Public | `{ question }` -> `{ answer, grounded, refused, dataPointsUsed }` |
| `GET /api/matches/:id/summaries` | Public | Returns completed innings summaries with 3 grounded highlights (G2) |
| `POST /api/matches/:id/simulate` | Admin | Triggers the next `demo` ball (401 unauthenticated, 403 for `fan`) |
| `GET /api/real-matches` | Public | Real-time provider fixtures (`?refresh=1` optional with cooldown); strictly isolated from `demo` |
| `GET /api/real-matches/:id` | Public | Normalized real-match detail and scorecard (`?refresh=1` optional); returns 404 for `demo` |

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

Spins up `mongo` (`mongo:7`), `redis`, `api-1` (running the simulator), `api-2` (subscribed via Redis pub/sub), and `nginx` load-balancing HTTP and `/ws` on port `8080`. Both instances connect to MongoDB (atomic `counters` sequence numbers and unique indexes) and share chat rate limits via Redis sorted sets. Pass `MONGODB_URI` to point Docker at MongoDB Atlas instead.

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
| `MONGODB_URI` | empty | MongoDB connection string (Atlas SRV or local `mongod`). When set, uses `MongoKrikbuzzDatabase`; when empty, falls back to SQLite |
| `MONGODB_DB_NAME` | `krikbuzz_live` | MongoDB database name |
| `DB_PATH` | `./data/krikbuzz.db` | Fallback SQLite database file path (used only when `MONGODB_URI` is empty) |
| `SERVE_STATIC` | `true` | Serve built `dist/` frontend bundle with SPA fallback when present |
| `REDIS_URL` | empty | Enables Redis pub/sub fan-out and distributed chat rate limiting (G1) |
| `BALL_INTERVAL_MS` | `2800` | Demo simulator cadence (ms) |
| `ENABLE_SIMULATOR` | `true` | Toggle the background `demo` simulator per instance |
| `DEMO_OVERS_LIMIT` | `5` | Overs per innings in the looping `demo` match |
| `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | seeded dev values | Initial admin account seeded on startup |
| `SEED_DEMO_FAN` / `DEMO_FAN_EMAIL` / `DEMO_FAN_PASSWORD` | `true` / `fan@krikbuzz.local` / `fan123` | Optional seeded test fan account |
| `GEMINI_API_KEY` / `GROQ_API_KEY` / `OPENROUTER_API_KEY` | empty | Optional LLM keys for commentary, moderation, Q&A, and summaries (`GROQ_MODEL` defaults to `qwen/qwen3.8-27b`, verified live) |
| `CRICKET_API_KEY` | empty | Optional CricketData.org / CricAPI key (backend-only) for real-time fixtures; never commit `.env` |
| `CRICKET_API_BASE_URL` | `https://api.cricapi.com/v1` | Base URL for the real-time cricket data provider |
| `REAL_MATCH_CACHE_SECONDS` | `60` | Server-side cache TTL (seconds) for `/api/real-matches` list responses |

## Tests, CI, and build

GitHub Actions (`.github/workflows/ci.yml`) runs these checks on every push and pull request to `main`:

```bash
npm run typecheck   # Type-checks frontend and backend
npm test            # Runs 7 test files (39 tests), plus mongoDb.test.ts (4 tests) when TEST_MONGODB_URI is set
npm run build       # Builds dist/ (Vite) and dist-server/ (TypeScript)
```

Test coverage highlights:
- `src/lib/__tests__/cricketMath.test.ts`: overs (legal balls only), extras, batter/bowler stats, `seq` replay deduplication, prediction scoring (`10`/`3`/`0`).
- `src/lib/__tests__/mockService.test.ts`: local demo role checks, prediction lock/duplicate rules, chat 422/429, and grounded Q&A refusal.
- `src/lib/__tests__/ballAnimation.test.ts`: verifies outcome-to-animation specs (`DOT BALL`, `1 RUN`, `2 RUNS`, `3 RUNS`, `FOUR!`, `SIX!`, `WICKET!`, `WIDE BALL`, `NO BALL`).
- `src/lib/__tests__/fanChat.test.ts`: deduplicated ball/summary/message timeline, consecutive sender grouping, initials, and transparent `Crowd Pulse` calculation.
- `server/src/__tests__/contract.test.ts`: health and security headers, malformed JSON 400, signup/login/`/api/auth/me`, admin-only simulate (401/403/201), `/api/matches/:id`, replay ordering, 50 concurrent WebSocket clients receiving live balls under 1s, prediction lock/no-double/leaderboard scoring, dual-user simultaneous chat, `replyTo`, reaction add/toggle/400 invalid emoji, WS `chat_reaction` broadcast, chat 422 moderation and 429 rate limit, `isGroundedText` number guard, async commentary persistence, and G2 3-highlight innings summaries.
- `server/src/__tests__/mongoDb.test.ts`: integration tests against real MongoDB (unique users, concurrent atomic ball `seq`, replay, unique predictions, scoring, leaderboard aggregation, chat replies/reactions, summaries, reset).
- `server/src/__tests__/realCricket.test.ts`: unconfigured empty state (no fake data), competition classification and sorting, `demo` isolation (404 on `/api/real-matches/demo`), caching, and graceful HTTP 429 handling.
- `server/src/__tests__/scaling.test.ts`: verifies `X-Instance-Id`, `GET /api/status` without altering `/api/health`, and cross-instance fan-out from `hub-1` to a client connected only to `hub-2` within 1s (G1).

## Walkthrough notes

1. **How a reconnecting fan gets missed balls**: The client tracks `lastSeq` and connects to `/ws?matchId=<id>&since=<lastSeq>`. The hub sets `replaying = true`, buffers any live events arriving during replay, streams every persisted ball with `seq > lastSeq` in ascending order, flushes buffered balls strictly greater than the highest sent `seq`, and sends `replay_complete`.
2. **How AI is prevented from inventing stats**: Commentary, Q&A, and innings summaries receive only a structured JSON snapshot computed directly from persisted deliveries. `isGroundedText` checks every numeric token in an LLM reply against allowed snapshot values. Any ungrounded reply or provider failure falls back to the deterministic engine, and out-of-scope questions are refused explicitly. Ball commentary runs asynchronously after the live ball is published so it never blocks delivery.
3. **What breaks first at 100,000 fans**: Single-node WebSocket fan-out CPU/RAM, SQLite single-writer contention, and OS file descriptors. Single-serialize broadcasting (`serializeHubEvent` once per match event) and Redis-backed pub/sub + rate limiting are already implemented. At 100k scale, move durable writes to Postgres with read replicas, run stateless horizontal WS nodes behind Redis/NATS/Kafka, and put `/api/matches/:id/balls` catch-up reads behind an edge CDN cache.

## AI usage log

This project uses AI in two places:

### 1. Development assistance
- **Tool:** Antigravity (Google DeepMind coding assistant).
- **Used for:** Scaffolding the React/TypeScript frontend (including the dark broadcast UI, `OverRunsChart`, and lazy-loaded Three.js / React Three Fiber 3D stadium login scene with procedural textures and articulated player rigs), Express/WebSocket/SQLite backend, pure-Node PNG icon generator, `Dockerfile`, GitHub Actions CI workflow, unit/contract tests, and `ARCHITECTURE.md` / `README.md` documentation.
- **Verification:** All generated code was checked with `npm run typecheck`, `npm test` (39/39 standard tests across 7 files, plus 4/4 `mongoDb.test.ts` integration tests verified against MongoDB 8.3), a live 50-client WebSocket audit against MongoDB Atlas (50/50 ordered replay, 50/50 live delivery in 240 ms max), `npm run build` (both `dist/` with code-split Three.js chunk and `dist-server/`), secret scans across git history, and manual source audits.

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
- [x] Full backend API, MongoDB storage (`MONGODB_URI` with zero-config SQLite fallback), WebSocket hub (single-serialize broadcast), Redis pub/sub + distributed rate limiting, simulator, and contract tests
- [x] Live end-to-end audit verified against MongoDB Atlas (`dbDriver: "mongodb"`, 50-client WS fan-out in 240 ms max, 401/403/201 roles, 422/429 chat, 409 predictions, G2 summaries)
- [x] Fan Chat 2.0 (ball-aware timeline, persistent reactions, moment replies, Crowd Pulse, real presence, friendly 422/429 handling)
- [x] Live Ball Delivery Animation with broadcast result overlays, Replay, and Motion toggle
- [x] Real-Time Cricket Matches integration strictly isolated from the `demo` match (no fake real matches when unconfigured)
- [x] Per-tab `sessionStorage` auth isolation for concurrent multi-account testing
- [x] Multi-stage `Dockerfile`, `docker-compose.yml` (2 WS hubs + Redis + nginx), and GitHub Actions CI workflow (`.github/workflows/ci.yml`)
- [x] Deployed full-stack on Render (`https://krikbuzz-o3lz.onrender.com`) with `dbDriver: "mongodb"`, `llmProvider: "groq"`, and `simulatorEnabled: true`
- [ ] Verify repository visibility is set to **Public** on GitHub
- [ ] Keep `.env` untracked and rotate any `MONGODB_URI` password, `CRICKET_API_KEY`, or LLM key pasted into chat/screenshots before public submission
- [ ] Test the live Render link in an incognito window and optionally connect a custom domain (`VITE_SITE_URL` / `VITE_SUPPORT_EMAIL`)
- [ ] Confirm production `ADMIN_PASSWORD`, `SEED_DEMO_FAN`, and rotated keys are updated in Render Environment Variables
