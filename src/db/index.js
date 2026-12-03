const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

/**
 * Unified database adapter supporting PostgreSQL (production via DATABASE_URL)
 * and SQLite (zero-config local dev/testing via node:sqlite).
 */
class Database {
  constructor(options = {}) {
    this.databaseUrl = options.databaseUrl || '';
    this.sqlitePath = options.sqlitePath || './data/booking.db';
    this.isPostgres = Boolean(this.databaseUrl);
    this.pool = null;
    this.sqlite = null;
    this._sqliteTxQueue = Promise.resolve();
  }

  async init() {
    if (this.isPostgres) {
      this.pool = new Pool({
        connectionString: this.databaseUrl,
        ssl: this.databaseUrl.includes('localhost') || this.databaseUrl.includes('127.0.0.1')
          ? false
          : { rejectUnauthorized: false },
      });
      await this.pool.query(SCHEMA_SQL);
      await this._migratePostgres();
    } else {
      const { DatabaseSync } = require('node:sqlite');
      if (this.sqlitePath !== ':memory:') {
        fs.mkdirSync(path.dirname(path.resolve(this.sqlitePath)), { recursive: true });
      }
      this.sqlite = new DatabaseSync(this.sqlitePath);
      this.sqlite.exec('PRAGMA journal_mode = WAL;');
      this.sqlite.exec('PRAGMA busy_timeout = 5000;');
      this.sqlite.exec('PRAGMA foreign_keys = ON;');
      this.sqlite.exec(SCHEMA_SQL);
      this._migrateSqlite();
    }
  }

  async _migratePostgres() {
    await this.pool.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'USER';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE';
      ALTER TABLE events ADD COLUMN IF NOT EXISTS start_time TEXT NOT NULL DEFAULT '';
      ALTER TABLE events ADD COLUMN IF NOT EXISTS end_time TEXT NOT NULL DEFAULT '';
      ALTER TABLE events ADD COLUMN IF NOT EXISTS image_url TEXT NOT NULL DEFAULT '';
      ALTER TABLE events ADD COLUMN IF NOT EXISTS price DOUBLE PRECISION NOT NULL DEFAULT 0;
      ALTER TABLE events ADD COLUMN IF NOT EXISTS contact_info TEXT NOT NULL DEFAULT '';
      ALTER TABLE events ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT 'Hyderabad';
      ALTER TABLE holds ADD COLUMN IF NOT EXISTS seat_numbers TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS seat_numbers TEXT NOT NULL DEFAULT '[]';
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS amount DOUBLE PRECISION NOT NULL DEFAULT 0;
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'QR';
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_ref TEXT NOT NULL DEFAULT '';
      ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'PAID';
    `);
  }

  _migrateSqlite() {
    const userCols = this.sqlite.prepare(`PRAGMA table_info(users)`).all();
    if (!userCols.some((c) => c.name === 'role')) {
      this.sqlite.exec(`ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'USER'`);
    }
    if (!userCols.some((c) => c.name === 'status')) {
      this.sqlite.exec(`ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'ACTIVE'`);
    }

    // If an older local SQLite users table has CHECK (role IN ('USER', 'ORGANISER')) without ADMIN,
    // upgrade the table definition while preserving all rows.
    const usersSchema = this.sqlite
      .prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name='users'`)
      .get();
    if (usersSchema && usersSchema.sql && !usersSchema.sql.includes("'ADMIN'")) {
      this.sqlite.exec('PRAGMA foreign_keys = OFF;');
      this.sqlite.exec(`
        BEGIN TRANSACTION;
        CREATE TABLE users_new (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('ADMIN', 'ORGANISER', 'USER')),
          status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
          created_at BIGINT NOT NULL
        );
        INSERT INTO users_new (id, email, name, password_hash, role, status, created_at)
        SELECT id, email, name, password_hash, COALESCE(role, 'USER'), COALESCE(status, 'ACTIVE'), created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
        COMMIT;
      `);
      this.sqlite.exec('PRAGMA foreign_keys = ON;');
    }

    const eventCols = this.sqlite.prepare(`PRAGMA table_info(events)`).all();
    if (!eventCols.some((c) => c.name === 'start_time')) {
      this.sqlite.exec(`ALTER TABLE events ADD COLUMN start_time TEXT NOT NULL DEFAULT ''`);
    }
    if (!eventCols.some((c) => c.name === 'image_url')) {
      this.sqlite.exec(`ALTER TABLE events ADD COLUMN image_url TEXT NOT NULL DEFAULT ''`);
    }
    if (!eventCols.some((c) => c.name === 'price')) {
      this.sqlite.exec(`ALTER TABLE events ADD COLUMN price DOUBLE PRECISION NOT NULL DEFAULT 0`);
    }
    if (!eventCols.some((c) => c.name === 'end_time')) {
      this.sqlite.exec(`ALTER TABLE events ADD COLUMN end_time TEXT NOT NULL DEFAULT ''`);
    }
    if (!eventCols.some((c) => c.name === 'contact_info')) {
      this.sqlite.exec(`ALTER TABLE events ADD COLUMN contact_info TEXT NOT NULL DEFAULT ''`);
    }
    if (!eventCols.some((c) => c.name === 'city')) {
      this.sqlite.exec(`ALTER TABLE events ADD COLUMN city TEXT NOT NULL DEFAULT 'Hyderabad'`);
    }

    const holdCols = this.sqlite.prepare(`PRAGMA table_info(holds)`).all();
    if (!holdCols.some((c) => c.name === 'seat_numbers')) {
      this.sqlite.exec(`ALTER TABLE holds ADD COLUMN seat_numbers TEXT NOT NULL DEFAULT '[]'`);
    }

    const bookingCols = this.sqlite.prepare(`PRAGMA table_info(bookings)`).all();
    if (!bookingCols.some((c) => c.name === 'seat_numbers')) {
      this.sqlite.exec(`ALTER TABLE bookings ADD COLUMN seat_numbers TEXT NOT NULL DEFAULT '[]'`);
    }
    if (!bookingCols.some((c) => c.name === 'amount')) {
      this.sqlite.exec(`ALTER TABLE bookings ADD COLUMN amount DOUBLE PRECISION NOT NULL DEFAULT 0`);
    }
    if (!bookingCols.some((c) => c.name === 'payment_method')) {
      this.sqlite.exec(`ALTER TABLE bookings ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'QR'`);
    }
    if (!bookingCols.some((c) => c.name === 'payment_ref')) {
      this.sqlite.exec(`ALTER TABLE bookings ADD COLUMN payment_ref TEXT NOT NULL DEFAULT ''`);
    }
    if (!bookingCols.some((c) => c.name === 'payment_status')) {
      this.sqlite.exec(`ALTER TABLE bookings ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'PAID'`);
    }
  }

  async close() {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
    if (this.sqlite) {
      this.sqlite.close();
      this.sqlite = null;
    }
  }

  _adaptSql(sql, params = []) {
    if (this.isPostgres) return { sql, params };
    const adaptedParams = [];
    const adaptedSql = sql.replace(/\$(\d+)/g, (_, indexStr) => {
      const idx = Number(indexStr) - 1;
      adaptedParams.push(params[idx]);
      return '?';
    });
    return { sql: adaptedSql, params: adaptedParams };
  }

  async query(sql, params = []) {
    if (this.isPostgres) {
      const res = await this.pool.query(sql, params);
      return { rows: res.rows, rowCount: res.rowCount };
    }
    const { sql: adaptedSql, params: adaptedParams } = this._adaptSql(sql, params);
    const cleanSql = adaptedSql.replace(/\s+FOR UPDATE\b/gi, '');
    const stmt = this.sqlite.prepare(cleanSql);
    if (/^\s*SELECT\b/i.test(cleanSql)) {
      const rows = stmt.all(...adaptedParams);
      return { rows, rowCount: rows.length };
    }
    const info = stmt.run(...adaptedParams);
    return { rows: [], rowCount: Number(info.changes) };
  }

  async withTransaction(fn) {
    if (this.isPostgres) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const tx = {
          isPostgres: true,
          async query(sql, params = []) {
            const res = await client.query(sql, params);
            return { rows: res.rows, rowCount: res.rowCount };
          },
        };
        const result = await fn(tx);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch (_) {
          // Ignore
        }
        throw err;
      } finally {
        client.release();
      }
    }

    const runTx = async () => {
      this.sqlite.exec('BEGIN IMMEDIATE');
      try {
        const self = this;
        const tx = {
          isPostgres: false,
          async query(sql, params = []) {
            const { sql: adaptedSql, params: adaptedParams } = self._adaptSql(sql, params);
            const cleanSql = adaptedSql.replace(/\s+FOR UPDATE\b/gi, '');
            const stmt = self.sqlite.prepare(cleanSql);
            if (/^\s*SELECT\b/i.test(cleanSql)) {
              const rows = stmt.all(...adaptedParams);
              return { rows, rowCount: rows.length };
            }
            const info = stmt.run(...adaptedParams);
            return { rows: [], rowCount: Number(info.changes) };
          },
        };
        const result = await fn(tx);
        this.sqlite.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          this.sqlite.exec('ROLLBACK');
        } catch (_) {
          // Ignore
        }
        throw err;
      }
    };

    const next = this._sqliteTxQueue.then(runTx, runTx);
    this._sqliteTxQueue = next.catch(() => {});
    return next;
  }
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('ADMIN', 'ORGANISER', 'USER')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  organizer_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Music',
  city TEXT NOT NULL DEFAULT 'Hyderabad',
  venue TEXT NOT NULL DEFAULT '',
  event_date TEXT NOT NULL DEFAULT '',
  start_time TEXT NOT NULL DEFAULT '',
  end_time TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  price DOUBLE PRECISION NOT NULL DEFAULT 0,
  contact_info TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  active_holds INTEGER NOT NULL DEFAULT 0 CHECK (active_holds >= 0),
  confirmed_bookings INTEGER NOT NULL DEFAULT 0 CHECK (confirmed_bookings >= 0),
  created_at BIGINT NOT NULL,
  CHECK (active_holds + confirmed_bookings <= capacity)
);

CREATE TABLE IF NOT EXISTS holds (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  seats INTEGER NOT NULL CHECK (seats > 0),
  seat_numbers TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'CONFIRMED', 'CANCELLED', 'EXPIRED')),
  expires_at BIGINT NOT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_holds_event_status_expires
  ON holds (event_id, status, expires_at);

CREATE INDEX IF NOT EXISTS idx_holds_user_created
  ON holds (user_id, created_at);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  hold_id TEXT UNIQUE NOT NULL REFERENCES holds(id),
  event_id TEXT NOT NULL REFERENCES events(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  seats INTEGER NOT NULL CHECK (seats > 0),
  seat_numbers TEXT NOT NULL DEFAULT '[]',
  amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'QR',
  payment_ref TEXT NOT NULL DEFAULT '',
  payment_status TEXT NOT NULL DEFAULT 'PAID',
  status TEXT NOT NULL CHECK (status IN ('CONFIRMED', 'CANCELLED')),
  idempotency_key TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  cancelled_at BIGINT
);

CREATE INDEX IF NOT EXISTS idx_bookings_user_created
  ON bookings (user_id, created_at);

CREATE TABLE IF NOT EXISTS event_seat_locks (
  event_id TEXT NOT NULL REFERENCES events(id),
  seat_number INTEGER NOT NULL CHECK (seat_number > 0),
  hold_id TEXT NOT NULL REFERENCES holds(id),
  booking_id TEXT,
  user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('HELD', 'CONFIRMED')),
  PRIMARY KEY (event_id, seat_number)
);

CREATE INDEX IF NOT EXISTS idx_seat_locks_hold
  ON event_seat_locks (hold_id);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  user_id TEXT NOT NULL REFERENCES users(id),
  idempotency_key TEXT NOT NULL,
  hold_id TEXT NOT NULL,
  response_status INTEGER NOT NULL,
  response_body TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, idempotency_key)
);
`;

module.exports = { Database };
