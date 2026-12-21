# Architecture — Krikbuzz Live

## System Overview

Krikbuzz Live separates the **Next.js web client (`frontend/`)** from the **Express + native `ws` real-time backend (`backend/`)** so WebSocket connections, the always-live `demo` ball simulator, and Redis Pub/Sub scaling operate independently of SSR/static asset serving.

```mermaid
flowchart LR
    Client["Mobile / Desktop Browser\n(Next.js + shadcn/ui + PWA)"]
    Proxy["Reverse Proxy / LB"]
    API1["backend Instance 1\n(Express + native ws)"]
    API2["backend Instance 2\n(Express + native ws)"]
    Redis["Redis\n(Pub/Sub + Rate Limit + Ball Cache)"]
    PG["PostgreSQL\n(Prisma ORM)"]
    LLM["NanoGPT API\n(gpt-4o-mini)"]

    Client <-- "REST + WS /ws?matchId=demo&since=seq" --> Proxy
    Proxy --> API1
    Proxy --> API2
    API1 <--> Redis
    API2 <--> Redis
    API1 --> PG
    API2 --> PG
    API1 -. "Async Commentary / Grounded Q&A / Moderation" .-> LLM
```

---

## Data Model (PostgreSQL + Prisma)

- **`User`**: `id`, `email` (unique), `passwordHash`, `name`, `role` (`fan` | `admin`), `createdAt`.
- **`Match`**: `id` (`"demo"` for always-live match), `title`, `teamA`, `teamB`, `status` (`live` | `innings_break` | `completed`), `currentInnings`, `oversLimit`.
- **`Ball`**: `id`, `matchId`, `seq`, `innings`, `over`, `ballInOver`, `isLegal`, `runs`, `extras`, `extraType` (`NONE` | `WD` | `NB`), `isWicket`, `batsman`, `bowler`, `commentary`.
  - **Integrity:** `@@unique([matchId, seq])` guarantees monotonic ordering with zero duplicate sequence numbers.
- **`Prediction`**: `id`, `userId`, `matchId`, `innings`, `over`, `bucket` (`0-5` | `6-10` | `11+`), `pointsAwarded`.
  - **Integrity:** `@@unique([userId, matchId, innings, over])` prevents double predictions at the database level.
- **`ChatMessage`**: `id`, `matchId`, `userId`, `userName`, `text`, `createdAt`.

---

## Key Engineering Decisions & Trade-offs

### 1. Native `ws` over Socket.IO
- **Decision:** Attach the lightweight `ws` library directly to Express's HTTP server at `/ws?matchId=<id>&since=<seq>`.
- **Why:** Automated contract tests and standard WebSocket clients expect RFC 6455 frames with raw JSON (`{ "type": "ball", "seq": ... }`). Socket.IO's custom framing protocol breaks standard WS clients.

### 2. Gapless Reconnect Replay (`since=<seq>`)
- **Flow:** When a fan reconnects with `?since=42`, the server buffers incoming live Pub/Sub messages for that socket, queries stored balls where `seq > 42 ORDER BY seq ASC`, sends the missed balls in order, deduplicates any buffered live events with `seq <= lastReplayedSeq`, and then flushes live events seamlessly.

### 3. Non-Blocking Grounded AI
- **Commentary (`M6a`):** The ball event is broadcast to all WebSocket clients **immediately** (`< 50ms`). AI commentary runs asynchronously afterward and pushes a `type: "commentary"` update keyed by `seq`.
- **Ask the Match (`M6b`):** The server computes deterministic aggregates (top scorers, bowling figures, overs, run rate, recent deliveries) from PostgreSQL and passes *only* that verified JSON fact sheet to the LLM (`temperature: 0`) with a strict refusal rule for out-of-scope questions.

### 4. What Breaks First at 100,000 Fans?
1. **Single-process WS fan-out & memory:** Solved by horizontally scaling `backend` instances behind a WebSocket-aware load balancer using **Redis Pub/Sub** (`G1`).
2. **Reconnect DB storms:** If 20,000 fans drop and reconnect simultaneously with `since=<seq>`, querying PostgreSQL for every client saturates DB connections. Solved by caching the last N balls per match in a **Redis Sorted Set** (`ZRANGEBYSCORE`) so 99% of reconnects never hit PostgreSQL.
