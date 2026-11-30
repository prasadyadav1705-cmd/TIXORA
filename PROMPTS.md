# PROMPTS.md — AI Collaboration & Engineering Log

This document records the prompts, AI-generated designs, mistakes caught during implementation/review, and the fixes applied.

## Session 1 — Architecture & Database Guarantees

### 1. SQLite Transaction Concurrency Bug (Caught Before Testing)
- **Context**: To make the app runnable with zero external setup locally while supporting PostgreSQL in production, we used Node 24's built-in `node:sqlite` (`DatabaseSync`) alongside `pg`.
- **Where the AI approach had a flaw**: Initial `withTransaction` implementation opened `BEGIN IMMEDIATE` on the single `DatabaseSync` connection inside an `async` function. Because `tx.query` is `async`, two concurrent Express requests in the same Node process would interleave on the `await` boundary and throw `cannot start a transaction within a transaction`.
- **Fix applied**: Added an in-process async mutex queue (`this._sqliteTxQueue`) in `src/db/index.js` when running on SQLite, while PostgreSQL continues to use `pool.connect()` per transaction with `SELECT ... FOR UPDATE` row locks.

### 2. Concurrent Identical Idempotent Retries in PostgreSQL
- **Context**: `confirmHold` checks `idempotency_keys` before confirming a hold.
- **Where the AI approach had a subtle race**: Checking `idempotency_keys` *only* before acquiring `SELECT ... FOR UPDATE` on `holds` leaves a race window if two identical confirm requests arrive simultaneously: Request B passes the initial `idempotency_keys` check while Request A hasn't committed yet, waits on the `holds` row lock, and then fails with `409 HOLD_NOT_ACTIVE` after Request A commits.
- **Fix applied**: Re-check `idempotency_keys` *after* acquiring the `FOR UPDATE` lock on the `holds` row in `src/services/bookingService.js`, so Request B sees Request A's committed idempotency record and returns the exact same `201` booking.

### 3. PostgreSQL `BIGINT` String Serialization
- **Context**: Timestamps (`created_at`, `expires_at`, `updated_at`) are stored as `BIGINT` epoch milliseconds.
- **Where the AI approach needed adjustment**: `node-postgres` (`pg`) returns `BIGINT` columns as JavaScript strings to avoid 64-bit precision loss, whereas SQLite returns numbers.
- **Fix applied**: Normalized all numeric and timestamp fields with `Number(...)` in `formatEvent`, `formatHold`, and `formatBooking` so both database backends return identical JSON types.

### 4. Reused Positional Parameter Bug in SQLite Adapter (Caught by Test Suite)
- **Context**: `createHold` and `expireHoldsForEvent` reuse positional parameters like `$1` multiple times in a single SQL statement (e.g., `SET active_holds = active_holds + $1 WHERE id = $2 AND (capacity - active_holds - confirmed_bookings) >= $1`).
- **Where the AI was wrong**: `_adaptSql` naively replaced `/\$\d+/g` with `?` without expanding the `params` array in placeholder appearance order, causing SQLite to bind `eventId` to the third `?` and causing all `createHold` calls to fail with `409`.
- **Fix applied**: Updated `_adaptSql(sql, params)` in `src/db/index.js` to build `adaptedParams` by mapping each `$N` match to `params[N - 1]`.

## Session 2 — Auth UX, RBAC, Prisma Schema, Jest Suite & React/TypeScript Upgrade

### 5. Empty Database Confusion on Login Screen
- **Context**: Opening `http://localhost:3000` and submitting credentials on the Log In tab returned `401 Invalid email or password` because `./data/booking.db` had `0` users.
- **Fix applied**: Added a **Confirm Password** field, email regex validation, loading states, success toasts, HTTP-only cookie session support (`POST /api/auth/logout`), and a clear hint on the login form directing new users to Sign Up.

### 6. Jest Test Discovery Conflict
- **Context**: Adding Jest + Supertest (`test/seatlock.jest.test.js`) alongside the existing `node:test` file (`test/guarantees.test.js`) caused Jest to execute `test/guarantees.test.js` and fail with `Your test suite must contain at least one test`.
- **Fix applied**: Added `"jest": { "testMatch": ["**/test/*.jest.test.js"] }` in `package.json` and kept `npm run test:node` for `node:test`.

### 7. Testing Results & Environment Scope
- **Executed locally**: `npm test` (Jest + Supertest, 9/9 tests passed) and `npm run build` (`tsc --noEmit && vite build`, 0 errors) against SQLite (`:memory:`).
- **PostgreSQL note**: `psql` / local PostgreSQL is not installed on this machine and `DATABASE_URL` is not yet configured. All SQL queries, `FOR UPDATE` row locks, `CHECK` constraints, and `prisma/migrations/0001_init/migration.sql` are written for PostgreSQL and ready to verify against Neon PostgreSQL once `DATABASE_URL` is set.

## Session 3 — TIXORA Rebrand, 3-Role RBAC, Categories & Event CRUD

### 8. Rebranding & Premium UI Redesign (TIXORA)
- **Context**: Rebranded the application to **TIXORA** (*Every Seat. Every Moment.* — *Discover Events. Reserve Seats. Create Memories.*) with a midnight-navy, deep-purple, and electric-violet/blue glassmorphic React + TypeScript UI using Framer Motion and Lucide icons.
- **Components built**: Sticky responsive `Navbar`, cinematic Hero & Discovery (`EventCard`), interactive `EventDetails` seat map with 120-second hold countdown, digital-ticket `MyBookings`, `UserDashboard`, `OrganiserDashboard`, `AdminDashboard`, and `AuthView`.

### 9. Public Signup Role Security & 3-Role RBAC (`ADMIN`, `ORGANISER`, `USER`)
- **Where the earlier prototype was too permissive**: An earlier iteration allowed selecting `ORGANISER` during public registration.
- **Fix applied**:
  - Locked `POST /api/auth/signup` so public registration **always** assigns `role = 'USER'` and ignores any client-supplied role.
  - Added `ADMIN` role support across `src/db/index.js`, `prisma/schema.prisma`, `prisma/migrations/0001_init/migration.sql`, `src/services/authService.js`, and `src/middleware/auth.js`.
  - Added Admin-only endpoints (`GET /api/admin/users`, `PATCH /api/admin/users/:id/role`, `PATCH /api/admin/users/:id/status`, `GET /api/admin/bookings`) and prevented any user/admin from changing their own role or status (`403 FORBIDDEN`).
  - Added safe SQLite migration in `src/db/index.js` (`_migrateSqlite`) to upgrade older local `users` tables to allow `'ADMIN'` and add `status`, `start_time`, `image_url`, and `price` without losing existing rows.

### 10. Backend Category Filtering & Event CRUD
- **Where the earlier backend was incomplete**: `GET /api/events` ignored `?category=` and `?q=` query parameters, and `PUT /api/events/:id` / `DELETE /api/events/:id` were missing.
- **Fix applied**:
  - Updated `bookingService.listEvents` to filter by `category` and `search` directly in SQL.
  - Implemented `updateEvent` (blocking capacity reductions below `active_holds + confirmed_bookings` with `409 CAPACITY_CONFLICT` and enforcing owner-only for `ORGANISER` / all events for `ADMIN`), `deleteEvent` (blocking deletion if active holds or confirmed bookings exist), and `getEventBookings` for attendee lists.

### 11. End-to-End Audit & Verification
- **Frontend build (`npm run build`)**: `tsc --noEmit && vite build` passed in 4.46s (0 TypeScript errors).
- **Automated tests (`npm test`)**: 9/9 Jest + Supertest integration tests passed in 8.54s covering RBAC, self-promotion prevention, event CRUD, category filtering, file-backed persistence across restarts, and G1–G5 guarantees.
- **Live API audit (`http://localhost:3000`)**: Verified `USER` signup/login, `ADMIN` user promotion & analytics, `ORGANISER` event CRUD & attendees, and `USER` category filtering, holding, idempotent confirmation, cancellation, and reconciliation (`reconciled: true`).
- **Remaining deployment step**: Connect `DATABASE_URL` to a Neon/Render PostgreSQL instance, run `npx prisma migrate deploy`, and deploy to Render using `render.yaml`.
