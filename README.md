# Krikbuzz Live

A mobile-first, real-time cricket match centre with live WebSocket ball-by-ball updates, sequence-based reconnect replay, over predictions, a live leaderboard, moderated fan chat, and grounded AI commentary & Q&A.

---

## Tech Stack
- **Frontend (`frontend/`):** Next.js (App Router, TypeScript), Tailwind CSS, `shadcn/ui`, PWA
- **Backend (`backend/`):** Express.js (TypeScript), native `ws` WebSockets, Prisma ORM, PostgreSQL, Redis (`ioredis`)
- **Auth:** Stateless JWT Bearer (`HS256`) + `bcryptjs` with server-enforced `fan` and `admin` roles
- **AI (`NanoGPT`):** OpenAI SDK targeting `https://nano-gpt.com/api/v1` (`openai/gpt-4o-mini`)

---

## Quick Start (Local)

### 1. Prerequisites
- Node.js 22+ & `pnpm` 10+
- PostgreSQL 15+ & Redis 7+

### 2. Environment Setup
Copy `.env.example` to `backend/.env` and `frontend/.env.local` and fill in your credentials:
```bash
cp .env.example backend/.env
```
See `.env.example` for all required variables (`DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `NANOGPT_API_KEY`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`).

### 3. Backend Setup
```bash
cd backend
pnpm install
pnpm prisma:generate
pnpm prisma:migrate
pnpm prisma:seed
pnpm dev
```

### 4. Frontend Setup
```bash
cd frontend
pnpm install
pnpm dev
```

### 5. Run Tests
```bash
# Unit tests (backend)
cd backend && pnpm test

# Contract & 50-client WebSocket load tests (against running backend)
cd tests && pnpm install
pnpm contract
pnpm ws-load
```

---

## Test Logins (Seeded)
| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@krikbuzz.live` | `Admin@1234` |
| **Fan** | `fan@krikbuzz.live` | `Fan@1234` |

*(Public signup via `POST /api/auth/signup` always creates `fan` accounts.)*

---

## Feature Status
- [x] **Day 1:** Two-folder `pnpm` TypeScript setup (`backend/` + `frontend/`), PostgreSQL Prisma schema, JWT Bearer auth (`signup`, `login`, `requireAuth`, `requireAdmin`), `/api/health`, cricket math engine & unit tests
- [x] **Day 2:** Always-live `demo` ball simulator, `/api/matches`, `/api/matches/:id/balls?since=<seq>`, `/api/matches/:id/simulate` (admin), native `ws` hub with gapless replay & Redis Pub/Sub (`G1`)
- [x] **Day 3:** Over predictions (`0-5`, `6-10`, `11+`), lock & auto-scoring (`10`/`3`/`0`), live leaderboard, rate-limited (`5/10s`) & moderated (`422`) fan chat
- [x] **Day 4:** Non-blocking AI commentary (`M6a`), grounded "Ask the Match" Q&A (`M6b`), AI chat moderation, and 3-highlight innings summary (`G2`)
- [x] **Day 5:** Mobile-first `shadcn/ui` broadcast UI, auto-reconnect WS client, Voice "Ask the Match", PWA offline scorecard
- [x] **Day 6:** Automated contract test suite, 50-client WS load & reconnect replay test, optimistic zero-delay chat, and submission docs

---

## AI Usage Log
- **Architecture & Scaffolding:** Used AI coding assistant to plan the 6-day architecture, scaffold TypeScript boilerplate, and draft unit tests. All core cricket rules, database constraints, and API contracts were verified manually.
- **Runtime AI (NanoGPT):** Used exclusively for non-blocking ball commentary (`M6a`), chat abuse moderation (`M5`), grounded match Q&A (`M6b`), and innings highlights (`G2`).
