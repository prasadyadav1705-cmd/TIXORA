# SeatLock — Every Seat. Every Moment.

**SeatLock** is a Smart Event Ticket Booking and Reservation Platform (concerts, buses, workshops, conferences) built to enforce strict concurrency, idempotency, and inventory reconciliation guarantees at the **database level**.

## Guarantees

- **G1 — No Oversell, Ever**:
  - The `events` table enforces `CHECK (active_holds >= 0 AND confirmed_bookings >= 0 AND active_holds + confirmed_bookings <= capacity)`.
  - Every hold creation acquires a database-level write lock (`SELECT ... FOR UPDATE` in PostgreSQL; `BEGIN IMMEDIATE` + serialized transaction queue in SQLite) and executes a conditional atomic update:
    ```sql
    UPDATE events
    SET active_holds = active_holds + $1
    WHERE id = $2 AND (capacity - active_holds - confirmed_bookings) >= $1
    ```
    If `rowCount === 0`, the transaction rolls back and returns `409 Conflict`.

- **G2 — Holds Release Themselves**:
  - Holds have a configurable TTL (default 120 seconds).
  - **Lazy expiry-on-read**: Every event read, hold creation, confirmation, or cancellation first expires any lapsed `ACTIVE` holds for that event inside the locked transaction and decrements `active_holds` by the exact sum of expired seats.
  - **Background sweeper**: A periodic sweeper (`SWEEPER_INTERVAL_MS`, default 5s) proactively expires lapsed holds across all events.

- **G3 — Idempotent Confirmation**:
  - `POST /api/holds/:id/confirm` requires an `Idempotency-Key` header (or `idempotencyKey` in body).
  - `(user_id, idempotency_key)` is stored in `idempotency_keys` with a `PRIMARY KEY (user_id, idempotency_key)` inside the same transaction that confirms the hold and creates the booking.
  - Both sequential and concurrent retries with the same key return the exact same stored `201` booking without creating a duplicate. Reusing a key for a different hold returns `409 IDEMPOTENCY_KEY_CONFLICT`.

- **G4 — Owners Only**:
  - All mutations on holds and bookings (`confirm`, `cancel`) verify `resource.user_id === req.user.id` server-side from the verified JWT and return `403 Forbidden` otherwise.

- **G5 — Books Reconcile**:
  - Every state transition (`hold`, `expire`, `confirm`, `cancel`) updates the event's `active_holds` / `confirmed_bookings` counters and the `holds` / `bookings` ledger rows in the same atomic transaction.
  - `GET /api/events/:id/reconcile` verifies `available === capacity - active_holds - confirmed_bookings` against `SUM(seats)` of `ACTIVE` holds and `CONFIRMED` bookings.

## Tech Stack

- **Frontend**: React 19 + TypeScript + Vite (`client/`, compiled to `public/`)
- **Backend**: Node.js, Express, JWT (`jsonwebtoken`), `bcryptjs` (with HTTP-only cookie + Bearer token auth and `USER`/`ORGANISER` RBAC)
- **Database & Schema**: PostgreSQL (`pg`) + Prisma schema/migrations (`prisma/schema.prisma`, `prisma/migrations/0001_init/migration.sql`) when `DATABASE_URL` is set; SQLite (`node:sqlite`) for zero-config local development and testing
- **Testing**: Jest + Supertest (`npm test`) and Node test runner (`npm run test:node`)

## Quick Start (Local)

Requirements: Node.js >= 22

```bash
npm install
npm run build
npm test
npm start
```

Open `http://localhost:3000` in your browser. By default (with no `DATABASE_URL`), TIXORA uses a local SQLite database at `./data/booking.db`.

### Using PostgreSQL Locally

```bash
cp .env.example .env
# Edit .env and set DATABASE_URL=postgres://user:password@localhost:5432/tixora
npm start
```

## API Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | Health check & active database engine |
| `POST` | `/api/auth/signup` | No | Create account (`name`, `email`, `password`) |
| `POST` | `/api/auth/login` | No | Log in and receive JWT |
| `GET` | `/api/auth/me` | Yes | Get current signed-in user |
| `GET` | `/api/events` | Yes | List all events with live availability |
| `POST` | `/api/events` | Yes | Create an event (`name`, `capacity`, optional metadata) |
| `GET` | `/api/events/:id` | Yes | Get single event with live availability |
| `GET` | `/api/events/:id/reconcile` | Yes | Verify ledger reconciliation for an event |
| `POST` | `/api/events/:id/holds` | Yes | Place a hold (`seats`, optional `ttlSeconds`) |
| `POST` | `/api/holds/:id/confirm` | Yes | Confirm hold into booking (requires `Idempotency-Key`) |
| `POST` | `/api/holds/:id/cancel` | Yes | Cancel an active hold |
| `POST` | `/api/bookings/:id/cancel` | Yes | Cancel a confirmed booking |
| `GET` | `/api/my-bookings` | Yes | List signed-in user's holds and bookings |

## Deployment (Render / Railway)

This repository includes a `render.yaml` Blueprint for deploying the Node.js web service together with a managed PostgreSQL database:

1. Push this repository to GitHub.
2. In Render, choose **New + -> Blueprint** and select your GitHub repository.
3. Render will provision the PostgreSQL database, inject `DATABASE_URL` and a generated `JWT_SECRET`, and start `npm start`.
