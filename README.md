# Krikbuzz Live

Krikbuzz Live is a mobile-first, real-time cricket match centre. Fans can watch live ball-by-ball score updates in under a second, catch up on missed balls if their internet drops, predict runs for upcoming overs, chat with other fans, and ask questions about the match using AI.

---

## Live Demo & Test Accounts

- **Backend API (Render):** `https://krikbuzz-live-api-mhuy.onrender.com`
- **Health Check:** `GET /api/health` returns `{ "status": "ok" }`

### Seeded Test Logins
| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@krikbuzz.live` | `Admin@1234` |
| **Fan** | `fan@krikbuzz.live` | `Fan@1234` |

*(Public signup via `POST /api/auth/signup` always assigns the `fan` role.)*

---

## What the App Does (Features)

1. **Accounts and Roles (`M1`)**
   - Fans can sign up and log in using email and password.
   - Authentication uses JWT Bearer tokens (`Authorization: Bearer <token>`).
   - Roles (`fan` and `admin`) are enforced on the server. Only `admin` can trigger manual ball simulation (`POST /api/matches/:id/simulate`).

2. **Live Cricket Scoreboard and Simulator (`M2`)**
   - A built-in simulator runs an always-live `demo` match, emitting one delivery every 3 seconds and looping cleanly after two innings.
   - Scores, wickets, legal overs (excluding wides and no-balls), and current run rate are calculated accurately from stored deliveries.

3. **Real-Time WebSocket Updates and Catch-Up Replay (`M3` + `G1`)**
   - Every connected fan receives each new ball over native WebSockets (`/ws?matchId=<id>&since=<seq>`) in under 1 second.
   - If a fan loses network and reconnects, their client sends its last received sequence number (`since=<seq>`) and gets every missed ball in exact order before live balls resume.
   - Redis Pub/Sub is used so multiple backend server instances stay in sync.

4. **Over Predictions and Leaderboard (`M4`)**
   - Before an over begins, signed-in fans can predict how many runs will be scored: `0-5`, `6-10`, or `11+`.
   - Predictions lock as soon as the over starts, and each fan can make only one prediction per over.
   - When the over ends, points are awarded automatically (`10` points for exact match, `3` points for adjacent bucket) and shown on the live leaderboard.

5. **Moderated Fan Chat (`M5`)**
   - Real-time chat per match with instant optimistic UI updates.
   - Rate limited to 5 messages per 10 seconds per user (returns HTTP `429` if exceeded).
   - Abusive or offensive messages are blocked by moderation (returns HTTP `422`).

6. **AI Commentary, Grounded Q&A, and Innings Summary (`M6` + `G2`)**
   - **Ball Commentary:** Every ball gets a one-line commentary update asynchronously after the live ball is broadcast, so AI never slows down the live score. To save AI credits, LLM calls run on key events (boundaries, wickets, extras, end of over) when viewers are connected, and fast broadcast templates handle routine deliveries.
   - **Ask the Match:** Fans can ask questions like "Who is the top scorer?" or "What is the current run rate?". The backend computes exact stats from the database first and tells the AI to answer only from those numbers, refusing questions the data cannot answer.
   - **Innings Highlights:** When an innings ends, a 3-point summary is broadcast to fans.

7. **Mobile-First UI and Bonus Features (`M7` + Bonus)**
   - Built with Next.js, Tailwind CSS, and reusable `shadcn/ui` components (`Button`, `Input`, `Badge`, `Card`, `TabsBar`, `Skeleton`).
   - Light mode by default with a dark mode toggle in the header.
   - **Voice Ask the Match:** Fans can speak their question using the microphone button (Web Speech API).
   - **Offline PWA Support:** Caches the app shell and latest scorecard so fans can still view the last known score if they go offline.

---

## Tech Stack

- **Frontend (`frontend/`):** Next.js 16 (App Router, TypeScript), Tailwind CSS, `shadcn/ui`, PWA (`manifest.json`, `sw.js`)
- **Backend (`backend/`):** Express.js (TypeScript), `ws` (native WebSockets), Prisma ORM, PostgreSQL, Redis (`ioredis`)
- **AI Provider:** OpenAI SDK connected to NanoGPT (`https://nano-gpt.com/api/v1`, `openai/gpt-4o-mini`)
- **Testing (`backend/tests/` & `tests/`):** Vitest unit tests, automated API contract test script, and 50-client WebSocket load test

---

## Local Setup

### 1. Prerequisites
- Node.js 22+ and `pnpm` 10+
- PostgreSQL database and Redis instance

### 2. Environment Variables
Copy `.env.example` into `backend/.env` and `frontend/.env.local` and fill in your values:
- **Backend (`backend/.env`):** `PORT`, `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `CORS_ORIGIN`, `NANOGPT_API_KEY`, `NANOGPT_BASE_URL`, `AI_MODEL`
- **Frontend (`frontend/.env.local`):** `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`

### 3. Run Backend
```bash
cd backend
pnpm install
pnpm prisma:generate
pnpm exec prisma db push
pnpm prisma:seed
pnpm dev
```

### 4. Run Frontend
```bash
cd frontend
pnpm install
pnpm dev
```

### 5. Run Tests
```bash
# Backend unit tests (cricket math, replay buffer, predictions/rate-limit, AI grounding)
cd backend
pnpm test

# Automated API contract and 50-client WebSocket load tests (against running backend)
cd tests
pnpm install
pnpm contract
pnpm ws-load
```

---

## Required API & WebSocket Contract

- `GET /api/health` -> `{ "status": "ok" }`
- `POST /api/auth/signup` `{ email, password, name }` -> `{ "token": "...", "user": {...} }`
- `POST /api/auth/login` `{ email, password }` -> `{ "token": "...", "user": {...} }`
- `GET /api/matches`
- `GET /api/matches/:id/balls?since=<seq>` -> `{ "balls": [...] }`
- `WebSocket /ws?matchId=<id>&since=<seq>` -> JSON messages with `"type": "ball"` and increasing `"seq"`
- `POST /api/matches/:id/predictions` `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`)
- `GET /api/matches/:id/leaderboard`
- `POST /api/matches/:id/chat` `{ text }`
- `POST /api/matches/:id/ask` `{ question }` -> `{ "answer": "..." }`
- `POST /api/matches/:id/simulate` (admin only)

---

## AI Usage Log

- **Development Assistance:** AI coding tools were used to scaffold the initial TypeScript project structure, generate boilerplate routes/UI components, and draft test cases. All cricket domain math, database constraints, WebSocket replay logic, and API contracts were reviewed and verified with automated tests.
- **Runtime AI (NanoGPT):** Used only for key-event ball commentary, grounded "Ask the Match" Q&A, chat abuse classification, and 3-bullet innings summaries.
