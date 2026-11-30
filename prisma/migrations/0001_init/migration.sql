-- SeatLock PostgreSQL Migration (with CHECK constraints for G1-G5)

CREATE TABLE IF NOT EXISTS "users" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "email" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'USER' CHECK ("role" IN ('ADMIN', 'ORGANISER', 'USER')),
  "status" TEXT NOT NULL DEFAULT 'ACTIVE' CHECK ("status" IN ('ACTIVE', 'SUSPENDED')),
  "created_at" BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS "events" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizer_id" TEXT NOT NULL REFERENCES "users"("id"),
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "category" TEXT NOT NULL DEFAULT 'Music',
  "venue" TEXT NOT NULL DEFAULT '',
  "event_date" TEXT NOT NULL DEFAULT '',
  "start_time" TEXT NOT NULL DEFAULT '',
  "end_time" TEXT NOT NULL DEFAULT '',
  "image_url" TEXT NOT NULL DEFAULT '',
  "price" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "contact_info" TEXT NOT NULL DEFAULT '',
  "capacity" INTEGER NOT NULL CHECK ("capacity" > 0),
  "active_holds" INTEGER NOT NULL DEFAULT 0 CHECK ("active_holds" >= 0),
  "confirmed_bookings" INTEGER NOT NULL DEFAULT 0 CHECK ("confirmed_bookings" >= 0),
  "created_at" BIGINT NOT NULL,
  CONSTRAINT "events_capacity_invariant" CHECK ("active_holds" + "confirmed_bookings" <= "capacity")
);

CREATE TABLE IF NOT EXISTS "holds" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "event_id" TEXT NOT NULL REFERENCES "events"("id"),
  "user_id" TEXT NOT NULL REFERENCES "users"("id"),
  "seats" INTEGER NOT NULL CHECK ("seats" > 0),
  "seat_numbers" TEXT NOT NULL DEFAULT '[]',
  "status" TEXT NOT NULL CHECK ("status" IN ('ACTIVE', 'CONFIRMED', 'CANCELLED', 'EXPIRED')),
  "expires_at" BIGINT NOT NULL,
  "created_at" BIGINT NOT NULL,
  "updated_at" BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_holds_event_status_expires"
  ON "holds" ("event_id", "status", "expires_at");

CREATE INDEX IF NOT EXISTS "idx_holds_user_created"
  ON "holds" ("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "bookings" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "hold_id" TEXT NOT NULL UNIQUE REFERENCES "holds"("id"),
  "event_id" TEXT NOT NULL REFERENCES "events"("id"),
  "user_id" TEXT NOT NULL REFERENCES "users"("id"),
  "seats" INTEGER NOT NULL CHECK ("seats" > 0),
  "seat_numbers" TEXT NOT NULL DEFAULT '[]',
  "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "payment_method" TEXT NOT NULL DEFAULT 'QR',
  "payment_ref" TEXT NOT NULL DEFAULT '',
  "payment_status" TEXT NOT NULL DEFAULT 'PAID',
  "status" TEXT NOT NULL CHECK ("status" IN ('CONFIRMED', 'CANCELLED')),
  "idempotency_key" TEXT NOT NULL,
  "created_at" BIGINT NOT NULL,
  "cancelled_at" BIGINT
);

CREATE INDEX IF NOT EXISTS "idx_bookings_user_created"
  ON "bookings" ("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "idempotency_keys" (
  "user_id" TEXT NOT NULL REFERENCES "users"("id"),
  "idempotency_key" TEXT NOT NULL,
  "hold_id" TEXT NOT NULL,
  "response_status" INTEGER NOT NULL,
  "response_body" TEXT NOT NULL,
  "created_at" BIGINT NOT NULL,
  PRIMARY KEY ("user_id", "idempotency_key")
);
