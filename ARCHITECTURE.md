# Krikbuzz Live Architecture

This document describes the system topology, realtime replay protocol, persistent data model, AI grounding guardrails, and engineering trade-offs for Krikbuzz Live.

## 1. System Architecture

```mermaid
flowchart LR
  subgraph Client["Web Client (React + Vite + PWA)"]
    UI["Mobile-First Match Centre & Fan Chat 2.0"]
    AuthStore["sessionStorage (per-tab JWT & user)"]
    Cache["localStorage Scorecard Cache & Service Worker"]
    UI <--> AuthStore
    UI <--> Cache
  end

  Proxy["nginx Load Balancer (:8080)"]

  subgraph Hub1["Backend Instance 1 (api-1)"]
    API1["Express REST API"]
    WS1["WebSocket Hub (/ws)"]
    Sim["Demo Ball Simulator (2.8s)"]
    Real1["RealCricketService (TTL cache)"]
  end

  subgraph Hub2["Backend Instance 2 (api-2)"]
    API2["Express REST API"]
    WS2["WebSocket Hub (/ws)"]
    Real2["RealCricketService (TTL cache)"]
  end

  Redis["Redis (Pub/Sub + Rate Limits)"]
  DB[("MongoDB (or SQLite fallback)")]
  LLM["Optional LLM Provider (Gemini / Groq / OpenRouter)"]
  CricAPI["CricketData.org / CricAPI (optional)"]

  UI <-->|"HTTPS /api & WSS /ws"| Proxy
  Proxy <--> API1
  Proxy <--> WS1
  Proxy <--> API2
  Proxy <--> WS2

  Sim --> DB
  Sim -->|"Async commentary & summary"| LLM
  Sim --> Redis

  API1 <--> DB
  API2 <--> DB
  API1 <--> Redis
  API2 <--> Redis
  API1 -->|"Moderation & grounded Q&A"| LLM
  API2 -->|"Moderation & grounded Q&A"| LLM
  API1 <--> Real1
  API2 <--> Real2
  Real1 <-->|"GET /api/real-matches"| CricAPI
  Real2 <-->|"GET /api/real-matches"| CricAPI

  Redis -->|"Broadcast HubEvent"| WS1
  Redis -->|"Broadcast HubEvent"| WS2
```

When `REDIS_URL` is unset (local single-instance development), `PubSubBus` (`server/src/pubsub.ts`) switches transparently to an in-process `EventEmitter` and local sliding-window rate-limit map.

Real-time fixtures from `RealCricketService` (`server/src/realCricketService.ts`) remain strictly isolated from the simulated `demo` match: they never write into SQLite `matches` or `balls`, never emit on the `demo` WebSocket stream, and return HTTP 404 when queried via `/api/real-matches/demo`.

## 2. Reconnect and Missed-Ball Replay Flow

Every delivery is persisted with a strictly increasing integer `seq` per match. On initial load or reconnect after a network drop, the client passes its last processed `seq` in the WebSocket query string.

```mermaid
sequenceDiagram
  participant Client as Web Client (lastSeq = 12)
  participant WS as MatchWebSocketHub (/ws)
  participant DB as SQLite (balls)
  participant Bus as PubSubBus

  Client->>WS: Connect /ws?matchId=demo&since=12
  WS->>WS: Set replaying = true, highestBallSeqSent = 12
  par Concurrent live ball arrives
    Bus-->>WS: Live ball seq=15
    WS->>WS: Append to liveBuffer (not sent yet)
  and Ordered DB replay
    WS->>DB: SELECT * FROM balls WHERE match_id='demo' AND seq > 12 ORDER BY seq ASC
    DB-->>WS: Balls [13, 14]
    WS-->>Client: { type: "ball", seq: 13 }
    WS-->>Client: { type: "ball", seq: 14 }
    WS->>WS: highestBallSeqSent = 14
  end
  WS->>WS: Flush liveBuffer where ball.seq > 14
  WS-->>Client: { type: "ball", seq: 15 }
  WS->>WS: Set replaying = false
  WS-->>Client: { type: "replay_complete", count: 2 }
```

On the client side (`src/lib/cricketMath.ts`), `mergeAndSortBalls` deduplicates strictly by `seq` and sorts ascending, guaranteeing missed balls appear in exact chronological order before live updates.

## 3. Data Model

Both **MongoDB** (`server/src/mongoDb.ts`, active whenever `MONGODB_URI` is set) and the zero-config **SQLite** fallback (`server/src/db.ts`, WAL + `busy_timeout = 5000` + `foreign_keys = ON`) implement the shared async `IKrikbuzzDatabase` interface (`server/src/dbTypes.ts`). MongoDB stores documents across `users`, `matches`, `balls`, `predictions`, `chat_messages`, `chat_reactions`, `innings_summaries`, and `counters` (for atomic per-match `seq` increments via `findOneAndUpdate`).

```mermaid
erDiagram
  USERS ||--o{ PREDICTIONS : submits
  MATCHES ||--o{ BALLS : contains
  MATCHES ||--o{ PREDICTIONS : receives
  MATCHES ||--o{ CHAT_MESSAGES : hosts
  CHAT_MESSAGES ||--o{ CHAT_REACTIONS : receives
  MATCHES ||--o{ CHAT_REACTIONS : scopes
  USERS ||--o{ CHAT_REACTIONS : reacts
  MATCHES ||--o{ INNINGS_SUMMARIES : summarizes

  USERS {
    TEXT id PK
    TEXT email UK
    TEXT name
    TEXT password_hash
    TEXT role "fan | admin"
    TEXT created_at
  }

  MATCHES {
    TEXT id PK
    TEXT title
    TEXT series
    TEXT venue
    TEXT format
    INTEGER overs_limit
    TEXT status
    TEXT team_a_json
    TEXT team_b_json
    TEXT toss
    TEXT started_at
    INTEGER is_demo
  }

  BALLS {
    TEXT match_id PK,FK
    INTEGER seq PK
    INTEGER innings
    INTEGER over
    INTEGER ball_in_over
    TEXT batting_team
    TEXT bowling_team
    TEXT batter
    TEXT non_striker
    TEXT bowler
    INTEGER runs_off_bat
    INTEGER extra_runs
    INTEGER total_runs
    TEXT extra_type
    INTEGER is_legal
    INTEGER is_wicket
    TEXT wicket_type
    TEXT dismissed_batter
    TEXT fielder
    TEXT commentary
    TEXT commentary_status
    TEXT timestamp
  }

  PREDICTIONS {
    TEXT id PK
    TEXT match_id FK
    TEXT user_id FK
    TEXT user_name
    INTEGER innings
    INTEGER over
    TEXT bucket "0-5 | 6-10 | 11+"
    TEXT status "locked | scored"
    INTEGER actual_runs
    TEXT actual_bucket
    INTEGER points
    TEXT created_at
  }

  CHAT_MESSAGES {
    TEXT id PK
    TEXT match_id FK
    TEXT user_id FK
    TEXT user_name
    TEXT role
    TEXT text
    TEXT reply_to_json "optional quoted ball/message ref"
    TEXT timestamp
  }

  CHAT_REACTIONS {
    TEXT message_id PK,FK
    TEXT match_id FK
    TEXT user_id PK,FK
    TEXT emoji PK
    TEXT created_at
  }

  INNINGS_SUMMARIES {
    TEXT match_id PK,FK
    INTEGER innings PK
    TEXT batting_team
    TEXT score
    TEXT highlights_json
    TEXT generated_at
  }
```

Key database invariants:
- `BALLS` uses composite key `(match_id, seq)` (unique index `{ matchId: 1, seq: 1 }` in MongoDB). MongoDB increments sequence numbers atomically via a `counters` document (`findOneAndUpdate` `$inc`), while SQLite uses `BEGIN IMMEDIATE`, so sequence numbers never collide or skip under concurrent triggers.
- `PREDICTIONS` enforces `UNIQUE (match_id, user_id, innings, over)` at the database level so duplicate predictions are impossible even under concurrent POST requests. Duplicate key violations (`11000` in MongoDB, `UNIQUE constraint` in SQLite) normalize to `DuplicateEntryError` and return HTTP `409`.
- `CHAT_REACTIONS` uses composite primary key `(message_id, user_id, emoji)` so a fan cannot double-react with the same emoji; toggling deletes or inserts atomically and broadcasts a `chat_reaction` event with updated counts.
- `CHAT_MESSAGES.reply_to_json` is added via a safe additive `ALTER TABLE` migration when upgrading pre-existing databases.
- `idx_balls_match_innings_over` keeps over lock checks (`hasOverStarted`) and over scoring sums fast.
- External CricketData.org / CricAPI fixtures are normalized in memory inside `RealCricketService` and never persisted into `matches` or `balls`, keeping `demo` and real match data strictly separated.

## 4. AI Grounding and Non-Blocking Commentary Pipeline

```mermaid
flowchart TD
  Ball["Simulator inserts ball (seq N)"] --> Pub["Publish live ball immediately (WS fan-out)"]
  Pub --> Async["Async commentary job (non-blocking)"]
  Async --> Snap["Build structured JSON facts from stored ball/match"]
  Snap --> HasKey{"LLM key configured?"}
  HasKey -->|"No"| Det["Deterministic fact-only template"]
  HasKey -->|"Yes"| Call["Call Gemini / Groq / OpenRouter with timeout"]
  Call --> Check{"isGroundedText(output, facts) passes?"}
  Check -->|"No / Timeout"| Det
  Check -->|"Yes"| Save["Persist commentary & broadcast WS patch"]
  Det --> Save
```

How hallucinations are blocked:
1. Neither commentary, Q&A (`POST /api/matches/:id/ask`), nor innings summaries ever query outside sources or free-form memory. Only a computed JSON snapshot derived from stored `balls` is passed to the prompt.
2. `isGroundedText` (`server/src/ai.ts`) extracts every numeric token from the LLM reply and verifies that every number exists in the allowed snapshot set. Any reply containing an ungrounded number is rejected and replaced by the deterministic engine.
3. For out-of-scope questions (weather, future tournaments, career stats), the prompt instructs the model to emit `REFUSE:`, and the deterministic fallback returns `refused: true` with an explicit explanation.
4. Ball commentary executes after the live ball frame is published, so LLM latency never delays scoreboard updates.

## 5. Key Engineering Trade-Offs

| Decision | Choice Made | Why | Trade-off |
| --- | --- | --- | --- |
| Primary storage | Async `IKrikbuzzDatabase` with **MongoDB** (`server/src/mongoDb.ts` via `MONGODB_URI`) and SQLite fallback (`node:sqlite`) | Uses real MongoDB Atlas/local/Docker in production with atomic `counters` and unique indexes for multi-host scaling, while keeping zero-config local/offline fallback when `MONGODB_URI` is unset | Maintaining two adapters adds a small contract surface (mitigated by shared `DuplicateEntryError` and CI running `mongoDb.test.ts` against `mongo:7`) |
| Authentication | `scrypt` + HMAC-SHA256 JWT (Node `crypto`) | Zero extra auth dependencies, timing-safe signature and password checks, stateless verification across WS nodes | No built-in token revocation list without adding Redis blacklist |
| Realtime transport | Native `ws` + Redis pub/sub (`G1`) | Lightweight framing, direct query-param replay contract, pre-serialized once-per-event broadcast (`serializeHubEvent`) | No automatic long-polling fallback like Socket.IO (mitigated by REST `/balls?since=` catch-up) |
| Rate limiting | Redis sorted-set sliding window with local fallback | Accurate 5 msgs / 10s limit shared across `api-1` and `api-2` when Redis is enabled | Slight local drift only if Redis becomes temporarily unreachable |
| Wicket alerts | Browser `Notification` API | Zero third-party push relay or VAPID key setup needed | Alerts fire while a tab/window is open rather than background OS push when completely closed |
| Client fallback | `VITE_DATA_MODE=auto` probes `/api/health` | UI stays immediately demoable without a running server while connecting automatically to the live API when available | Adds one short health probe on first page load |
| 3D login background | Lazy-loaded Three.js / React Three Fiber with procedural rigs and `InstancedMesh` crowd | Runs completely locally with zero external `.glb` downloads, single draw call for 1,560 spectators, code-split out of the main match-centre bundle, and WebGL / Error Boundary / `prefers-reduced-motion` fallbacks | Procedural articulated rigs are lighter and less detailed than mocap character assets, and the lazy chunk adds ~242 kB gzipped on `/login` |
| Real vs demo match isolation | Dedicated `RealCricketService` and `/api/real-matches` endpoints with in-memory TTL cache (60s list / 30s detail) and single-flight deduplication | Keeps `demo` contract, simulator, predictions, and WS replay untouched; protects CricketData.org / CricAPI quotas; prevents fake real-match fallback when unconfigured | Per-instance in-memory cache can fetch independently across multiple pods unless backed by Redis |
| Per-tab auth storage | `window.sessionStorage` for JWT/user (`src/lib/storage.ts`), `localStorage` kept for offline scorecard cache and prefs | Allows testing two distinct accounts simultaneously in two browser tabs without refresh overwrites while clearing legacy `localStorage` auth keys | Browser "Duplicate Tab" clones `sessionStorage`, and closing a tab signs out that tab |
| Fan Chat 2.0 timeline & Crowd Pulse | Merge persisted chat, ball events, and innings summaries using deterministic IDs (`ball-${seq}`, `summary-${innings}`) plus transparent 60s score `(messages * 2 + reactions)` | Reconnect/replay never duplicates event cards, reactions persist in SQLite, viewer counts come strictly from real WS `presence`, and no sentiment or user counts are fabricated | Moment cards derive from already-loaded match balls, so older events outside the fetched slice are omitted |
| Live Ball Delivery Animation | Lightweight 2D/CSS outcome-synced trajectory (`LiveBallVisualizer.tsx`, `ballAnimation.ts`) | Avoids spawning a second expensive WebGL scene inside the match centre, triggers directly from real WS deliveries, supports Replay, and respects Motion toggle / `prefers-reduced-motion` | Less cinematic than a full 3D in-match replay, trading fidelity for smooth mobile battery and frame rates |

## 6. Frontend Visual Architecture

- **Match Centre (`src/`)**: Dark sports-broadcasting palette (`#151515` canvas, `#1C1C1C` / `#242424` surfaces, `#2C2C2C` borders, `#FF7939` warm orange accents, `#F5F5F2` primary text, `#929292` muted secondary text) with `tabular-nums` oversized scores, live `OverRunsChart` (`src/components/OverRunsChart.tsx`), outcome-synced `LiveBallVisualizer` (`src/components/LiveBallVisualizer.tsx`), and restrained CSS animations respecting `prefers-reduced-motion`.
- **Matches Hub & Real-Time Isolation (`src/pages/MatchesPage.tsx`, `src/components/RealMatchCard.tsx`, `src/pages/RealMatchDetailPage.tsx`)**: Pins the simulated `demo` match card at the top of `/` with a dashed orange border, followed by `Live Now`, `Upcoming`, and `Recently Completed` real-match sections filtered by competition. Real match cards use strict team-name innings matching so unbatted teams show `Yet to bat` instead of duplicating the opponent's score, and `/real-matches/:id` auto-refreshes every 45s strictly on `live` fixtures with no demo WS or simulator controls.
- **Fan Chat 2.0 (`src/components/FanChatPanel.tsx`, `src/lib/fanChat.ts`)**: Isolated right-column panel (`#111111` / `#1B1B1B` / `#FF7438`) merging real chat messages, ball-event cards (`FOUR!`, `SIX!`, `WICKET!`, `WIDE BALL`, `NO BALL`, `DOT BALL`, `INNINGS BREAK`), persistent reaction chips, compact `replyTo` previews, real WS `presence` count, `Crowd Pulse`, smart scrolling, multiline composer, and friendly 422/429 handling without altering surrounding match-centre components.
- **Full-Screen 3D Auth Layer (`src/pages/AuthPage.tsx`, `src/components/three/`)**:
  - **Layer 1 (`z-0`)**: `CricketBackgroundCanvas` locked to `position: fixed; inset: 0; width: 100vw; height: 100vh` rendering the full stadium (`CricketStadiumScene.tsx`) with procedural `CanvasTexture` turf/pitch/perimeter boards (`textures.ts`), 1,560 `InstancedMesh` animated spectators, 4 floodlight towers, and articulated 3D players executing a seamless 7.6s bowling/cover-drive/fielding cycle (`CricketPlayers.tsx`).
  - **Layer 2 (`z-[1]`)**: Subtle uniform radial dark vignette (`pointer-events-none`) preserving full-screen stadium visibility.
  - **Layer 3 (`z-10`)**: Transparent left column with branding, headline, and live `demo` match scoreboard preview.
  - **Layer 4 (`z-10`)**: Transparent right column holding the floating translucent glassmorphism card (`max-w-[380px]`, `rgba(21,21,21,0.2)`, `backdrop-filter: blur(6px)`, `18px` radius).
  - Camera framing shifts target slightly toward screen-right (negative X while looking toward `+Z`) so the central pitch, bowler, and batsman remain clear on the left-center while the stadium fills continuously behind both columns.

## 7. Scaling to 100,000 Concurrent Fans

What breaks first:
1. **Single-node WebSocket fan-out CPU/RAM and OS file descriptors**: one process holding 100k open TCP sockets saturates memory, event-loop send loops, and `ulimit -n`.
2. **SQLite single-writer lock contention**: concurrent chat messages, predictions, and balls serialize on one writer file lock (and multi-host containers cannot share a SQLite file over network filesystems safely).
3. **Database read storms on reconnect spikes**: if 20,000 fans lose signal together after a wicket and reconnect simultaneously, uncached `GET /balls?since=` queries can hammer the database.

Mitigations already in place:
- Single-serialize broadcast payloads once per match event (`server/src/wsHub.ts`) instead of calling `JSON.stringify` per socket.
- Redis pub/sub fan-out and Redis sorted-set chat rate limiting (`server/src/pubsub.ts`, `docker-compose.yml`).
- Stateless HS256 JWT auth across instances.

Next steps for 100k+ fans:
- Replace SQLite with **PostgreSQL** (connection pooling via PgBouncer + read replicas for `/leaderboard` and `/balls` history).
- Scale stateless WebSocket gateway pods horizontally behind a load balancer using Redis pub/sub (or **NATS / Kafka** for durable event fan-out).
- Serve immutable completed-over ball chunks and `/api/matches/:id/balls` catch-up snapshots from a **Redis hot cache or edge CDN**, and share `/api/real-matches` provider cache in Redis to protect external API quotas across pods.
- Throttle/aggregate WebSocket `presence` count broadcasts (for example, every 2-5 seconds per match rather than on every individual connect/disconnect) to avoid fan-out storms during wicket surges.
- Batch/coalesce non-critical UI updates (for example, leaderboard refreshes every few seconds during high-traffic over transitions) and add Web Push (`VAPID`) worker queues for background wicket notifications.
