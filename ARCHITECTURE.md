# Architecture - Krikbuzz Live

## Overview

Krikbuzz Live is split into two independent root folders:
- `frontend/`: A Next.js web application for fans on mobile and desktop.
- `backend/`: An Express.js API server, native WebSocket (`ws`) hub, ball simulator, and AI integration service.

Keeping them separate allows the WebSocket server and 3-second simulator loop to run continuously on a persistent Node host (Render), while the frontend can be served globally as a fast Next.js app (Vercel).

```mermaid
flowchart LR
    Browser["Fan Browser (Mobile / Desktop)\nNext.js + shadcn/ui + PWA"]
    Proxy["HTTPS / WSS Load Balancer"]
    API1["Backend Instance 1\nExpress + native ws"]
    API2["Backend Instance 2\nExpress + native ws"]
    Redis["Redis\nPub/Sub + Rate Limit + Recent Ball Cache"]
    PG["PostgreSQL\nPrisma ORM"]
    LLM["NanoGPT API\nopenai/gpt-4o-mini"]

    Browser <-- "REST + WS (/ws?matchId=demo&since=seq)" --> Proxy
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

- **User:** Stores `id`, `email` (unique), `passwordHash`, `name`, and `role` (`fan` or `admin`).
- **Match:** Stores `id` (`"demo"` for the always-live match), `title`, `teamA`, `teamB`, `status`, `currentInnings`, and `oversLimit`.
- **Ball:** Stores each delivery with `matchId`, `seq`, `innings`, `over`, `ballInOver`, `isLegal`, `runs`, `extras`, `extraType` (`NONE`, `WD`, `NB`), `isWicket`, `batsman`, `bowler`, and `commentary`.
  - A database unique constraint on `(matchId, seq)` guarantees strict ordering with no duplicate sequence numbers.
- **Prediction:** Stores `userId`, `matchId`, `innings`, `over`, `bucket` (`0-5`, `6-10`, `11+`), and `pointsAwarded`.
  - A unique constraint on `(userId, matchId, innings, over)` prevents duplicate predictions for the same over at the database level.
- **ChatMessage:** Stores `matchId`, `userId`, `userName`, `text`, and `createdAt`.

---

## Key Design Decisions and Trade-Offs

### 1. Native `ws` Instead of Socket.IO
- **Choice:** Attach the `ws` library directly to the Node HTTP server at `/ws?matchId=<id>&since=<seq>`.
- **Reason:** Standard WebSocket clients and automated test suites connect using raw RFC 6455 WebSocket frames and expect plain JSON (`{ "type": "ball", "seq": 1 }`). Socket.IO wraps messages in its own protocol, which breaks standard WebSocket clients.

### 2. Gapless Reconnect Replay (`since=<seq>`)
- When a client connects or reconnects with `?since=42`:
  1. The server marks the socket as `isReplaying = true` and temporarily buffers any incoming live events in memory.
  2. It loads all missed balls with `seq > 42` in ascending order (from the Redis recent-ball cache first, falling back to PostgreSQL if needed).
  3. It merges the replayed balls with the temporary buffer, skipping any duplicate `seq` numbers, sends them in order, and then switches the socket to live streaming.

### 3. Non-Blocking and Grounded AI
- **Non-Blocking Commentary:** When a ball is simulated, it is saved to PostgreSQL and broadcast over WebSockets immediately. Commentary generation runs asynchronously afterward and sends a separate `{ type: "commentary", seq, commentary }` update. To save AI credits, LLM calls only run on key events (boundaries, wickets, extras, over-end) when at least one viewer is connected; routine balls use varied broadcast templates.
- **Preventing Hallucinations in Ask the Match:** The backend runs deterministic queries on stored deliveries to build a verified JSON fact sheet (total score, wickets, overs, run rate, top batters, top bowlers, last 6 balls). The LLM receives only this JSON at `temperature: 0` and is instructed to refuse any question that cannot be answered from those numbers.

### 4. Fan Chat Speed, Moderation, and Rate Limiting
- **Speed:** The frontend displays sent messages immediately (optimistic UI) and promotes the confirmed server message without waiting for a page reload.
- **Moderation and Rate Limit:** Abusive messages are rejected with HTTP `422` before consuming a rate-limit slot. Valid messages are checked against a Redis sliding window (5 messages per 10 seconds) using pipelined commands, returning HTTP `429` when exceeded.

### 5. What Breaks First at 100,000 Fans?
1. **Single-Server WebSocket Memory and Event Loop:** One Node process cannot comfortably hold 100,000 open sockets. **Solution:** Run multiple backend instances behind a WebSocket-aware load balancer, connected through Redis Pub/Sub so every instance receives every match event.
2. **Reconnect Database Storms:** If thousands of fans drop network and reconnect at once with `?since=<seq>`, querying PostgreSQL for every reconnect would overload the database. **Solution:** Cache the latest 200 balls per match in a Redis Sorted Set (`ZADD` / `ZRANGEBYSCORE`), serving reconnect replays directly from Redis memory.
3. **Database Write Contention on Chat:** High-volume chat inserts can slow down Postgres. **Solution:** Batch or queue chat writes asynchronously while still broadcasting messages immediately over Redis Pub/Sub.
