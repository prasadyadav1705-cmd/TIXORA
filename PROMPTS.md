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
