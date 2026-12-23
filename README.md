# Krikbuzz Live (Frontend)

Mobile-first real-time cricket match centre built with React, TypeScript, Vite, and Tailwind CSS.

## What is included

- Live matches directory (`/`) and match centre (`/matches/:id`)
- Sticky scoreboard with runs, wickets, overs (legal balls only), current run rate, target/required rate, striker/non-striker, and bowler stats
- Sequence-ordered ball-by-ball commentary feed with automatic reconnect and missed-ball replay (`?matchId=<id>&since=<seq>`)
- Full batting, extras, bowling, and fall-of-wickets scorecard
- Over predictions (`0-5`, `6-10`, `11+`) with lock state, duplicate-submission protection, exact (10 pts) / adjacent (3 pts) scoring, and live leaderboard
- Realtime fan chat with rate-limit countdown (HTTP 429) and moderation rejection feedback (HTTP 422)
- Grounded "Ask the Match" Q&A panel with optional browser voice input
- Innings summary card with 3 highlights when an innings completes
- Admin-only simulation trigger (`POST /api/matches/:id/simulate`)
- PWA manifest, service worker app-shell caching, and offline scorecard fallback via `localStorage`
- Optional browser wicket notifications
- Privacy Policy (`/privacy`) and Terms and Conditions (`/terms`) pages
- SVG favicon (`public/favicon.svg`)

## Backend contract

The frontend integrates directly with these endpoints:

- `GET /api/health` -> `{ "status": "ok" }`
- `POST /api/auth/signup` `{ email, password, name }` -> `{ "token", "user" }`
- `POST /api/auth/login` `{ email, password }` -> `{ "token", "user" }`
- `GET /api/matches`
- `GET /api/matches/:id/balls?since=<seq>` -> `{ "balls": [...] }`
- `WS /ws?matchId=<id>&since=<seq>` -> JSON `{ "type": "ball", "seq": <int>, ... }`
- `POST /api/matches/:id/predictions` `{ innings, over, bucket }`
- `GET /api/matches/:id/leaderboard`
- `POST /api/matches/:id/chat` `{ text }`
- `POST /api/matches/:id/ask` `{ question }` -> `{ "answer": "..." }`
- `POST /api/matches/:id/simulate` (admin only)

## Local demo mode

When `VITE_DATA_MODE=auto` (default) and no backend responds to `GET /api/health`, the client automatically runs a local browser simulator for match `demo` (1 ball every 3 seconds). Once your backend is running on `http://localhost:8080` (proxied by Vite) or configured via `VITE_API_URL`, it switches cleanly to the live API and WebSocket hub.

Local demo admin login (local simulation mode only):
- Email: `admin@krikbuzz.local`
- Password: `admin123`

## Commands

```bash
npm install
npm run dev
npm test
npm run typecheck
npm run build
```

## Pre-launch checklist

- [x] Favicon added (`public/favicon.svg`)
- [x] No "Made with AI" tag
- [x] Privacy Policy page (`/privacy`)
- [x] Terms and Conditions page (`/terms`)
- [ ] Connect a custom domain in hosting DNS and set `VITE_SITE_URL` / `VITE_SUPPORT_EMAIL`
- [ ] Connect production backend API (`VITE_API_URL`) and WebSocket endpoint (`VITE_WS_URL`) with `VITE_DATA_MODE=api`
