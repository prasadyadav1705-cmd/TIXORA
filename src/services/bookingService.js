const crypto = require('crypto');
const { AppError } = require('../utils/errors');

function parseSeatNumbers(raw) {
  if (Array.isArray(raw)) return raw.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(Number).filter((n) => Number.isInteger(n) && n > 0);
    } catch (_) {
      return [];
    }
  }
  return [];
}

function formatEvent(row, seatLocks = null) {
  if (!row) return null;
  const capacity = Number(row.capacity);
  const activeHolds = Number(row.active_holds);
  const confirmedBookings = Number(row.confirmed_bookings);
  const formatted = {
    id: row.id,
    organizer_id: row.organizer_id,
    organizer_name: row.organizer_name || undefined,
    name: row.name,
    description: row.description,
    category: row.category,
    city: row.city || 'Hyderabad',
    venue: row.venue,
    event_date: row.event_date,
    start_time: row.start_time || '',
    end_time: row.end_time || '',
    image_url: row.image_url || '',
    price: row.price !== undefined && row.price !== null ? Number(row.price) : 0,
    contact_info: row.contact_info || '',
    capacity,
    active_holds: activeHolds,
    confirmed_bookings: confirmedBookings,
    available: capacity - activeHolds - confirmedBookings,
    created_at: Number(row.created_at),
  };
  if (seatLocks) {
    formatted.held_seats = seatLocks.held;
    formatted.confirmed_seats = seatLocks.confirmed;
  }
  return formatted;
}

function formatHold(row) {
  if (!row) return null;
  return {
    id: row.id,
    event_id: row.event_id,
    event_name: row.event_name || undefined,
    event_venue: row.event_venue || undefined,
    event_date: row.event_date || undefined,
    event_price: row.event_price !== undefined && row.event_price !== null ? Number(row.event_price) : 0,
    user_id: row.user_id,
    seats: Number(row.seats),
    seat_numbers: parseSeatNumbers(row.seat_numbers),
    status: row.status,
    expires_at: Number(row.expires_at),
    created_at: Number(row.created_at),
    updated_at: Number(row.updated_at),
  };
}

function formatBooking(row) {
  if (!row) return null;
  return {
    id: row.id,
    hold_id: row.hold_id,
    event_id: row.event_id,
    event_name: row.event_name || undefined,
    event_venue: row.event_venue || undefined,
    event_date: row.event_date || undefined,
    user_id: row.user_id,
    seats: Number(row.seats),
    seat_numbers: parseSeatNumbers(row.seat_numbers),
    amount: row.amount !== undefined && row.amount !== null ? Number(row.amount) : 0,
    payment_method: row.payment_method || 'QR',
    payment_ref: row.payment_ref || '',
    payment_status: row.payment_status || 'PAID',
    status: row.status,
    idempotency_key: row.idempotency_key,
    created_at: Number(row.created_at),
    cancelled_at: row.cancelled_at !== null && row.cancelled_at !== undefined ? Number(row.cancelled_at) : null,
  };
}

class BookingService {
  constructor(db, options = {}) {
    this.db = db;
    this.defaultHoldTtlSeconds = options.defaultHoldTtlSeconds || 120;
  }

  /**
   * Must be called inside a transaction where the event row is already locked
   * (FOR UPDATE in Postgres, or BEGIN IMMEDIATE in SQLite).
   */
  async expireHoldsForEvent(tx, eventId, now = Date.now()) {
    const sumRes = await tx.query(
      `SELECT COALESCE(SUM(seats), 0) AS expired_seats
       FROM holds
       WHERE event_id = $1 AND status = 'ACTIVE' AND expires_at <= $2`,
      [eventId, now]
    );
    const expiredSeats = Number(sumRes.rows[0]?.expired_seats || 0);
    if (expiredSeats > 0) {
      await tx.query(
        `DELETE FROM event_seat_locks
         WHERE hold_id IN (
           SELECT id FROM holds WHERE event_id = $1 AND status = 'ACTIVE' AND expires_at <= $2
         )`,
        [eventId, now]
      );
      await tx.query(
        `UPDATE holds
         SET status = 'EXPIRED', updated_at = $1
         WHERE event_id = $2 AND status = 'ACTIVE' AND expires_at <= $1`,
        [now, eventId]
      );
      await tx.query(
        `UPDATE events
         SET active_holds = active_holds - $1
         WHERE id = $2`,
        [expiredSeats, eventId]
      );
    }
    return expiredSeats;
  }

  /**
   * Background sweeper: finds events with lapsed ACTIVE holds and expires them
   * inside per-event locked transactions.
   */
  async sweepAllExpiredHolds(now = Date.now()) {
    const res = await this.db.query(
      `SELECT DISTINCT event_id
       FROM holds
       WHERE status = 'ACTIVE' AND expires_at <= $1`,
      [now]
    );
    let totalExpiredSeats = 0;
    for (const row of res.rows) {
      const expired = await this.db.withTransaction(async (tx) => {
        await tx.query(`SELECT id FROM events WHERE id = $1 FOR UPDATE`, [row.event_id]);
        return this.expireHoldsForEvent(tx, row.event_id, now);
      });
      totalExpiredSeats += expired;
    }
    return totalExpiredSeats;
  }

  async createEvent({
    organizerId,
    name,
    description = '',
    category = 'Music',
    city = 'Hyderabad',
    venue = '',
    eventDate = '',
    startTime = '',
    endTime = '',
    imageUrl = '',
    price = 0,
    contactInfo = '',
    capacity,
  }) {
    if (!name || typeof name !== 'string' || !name.trim()) {
      throw new AppError(400, 'INVALID_INPUT', 'Event name is required');
    }
    const parsedCapacity = Number(capacity);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity <= 0 || parsedCapacity > 1000000) {
      throw new AppError(400, 'INVALID_INPUT', 'Capacity must be a positive integer');
    }
    const parsedPrice = Number(price || 0);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      throw new AppError(400, 'INVALID_INPUT', 'Ticket price must be 0 or greater');
    }

    const id = crypto.randomUUID();
    const now = Date.now();
    await this.db.query(
      `INSERT INTO events (id, organizer_id, name, description, category, city, venue, event_date, start_time, end_time, image_url, price, contact_info, capacity, active_holds, confirmed_bookings, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 0, 0, $15)`,
      [
        id,
        organizerId,
        name.trim(),
        String(description || '').trim(),
        String(category || 'Music').trim(),
        String(city || 'Hyderabad').trim(),
        String(venue || '').trim(),
        String(eventDate || '').trim(),
        String(startTime || '').trim(),
        String(endTime || '').trim(),
        String(imageUrl || '').trim(),
        parsedPrice,
        String(contactInfo || '').trim(),
        parsedCapacity,
        now,
      ]
    );

    return this.getEvent(id, now);
  }

  async updateEvent({ eventId, actorId, actorRole, updates, now = Date.now() }) {
    return this.db.withTransaction(async (tx) => {
      const evRes = await tx.query(`SELECT * FROM events WHERE id = $1 FOR UPDATE`, [eventId]);
      if (evRes.rowCount === 0) {
        throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
      }
      const existing = evRes.rows[0];

      if (actorRole !== 'ADMIN' && existing.organizer_id !== actorId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only edit your own events');
      }

      await this.expireHoldsForEvent(tx, eventId, now);
      const freshRes = await tx.query(`SELECT * FROM events WHERE id = $1`, [eventId]);
      const fresh = freshRes.rows[0];

      const nextName = updates.name !== undefined ? String(updates.name).trim() : fresh.name;
      if (!nextName) {
        throw new AppError(400, 'INVALID_INPUT', 'Event name cannot be empty');
      }
      const nextCapacity =
        updates.capacity !== undefined ? Number(updates.capacity) : Number(fresh.capacity);
      if (!Number.isInteger(nextCapacity) || nextCapacity <= 0) {
        throw new AppError(400, 'INVALID_INPUT', 'Capacity must be a positive integer');
      }
      const minRequired = Number(fresh.active_holds) + Number(fresh.confirmed_bookings);
      if (nextCapacity < minRequired) {
        throw new AppError(
          409,
          'CAPACITY_CONFLICT',
          `Cannot lower capacity below existing reservations (${minRequired})`
        );
      }

      const nextPrice =
        updates.price !== undefined ? Number(updates.price) : Number(fresh.price || 0);
      if (!Number.isFinite(nextPrice) || nextPrice < 0) {
        throw new AppError(400, 'INVALID_INPUT', 'Ticket price must be 0 or greater');
      }

      await tx.query(
        `UPDATE events
         SET name = $1,
             description = $2,
             category = $3,
             venue = $4,
             event_date = $5,
             start_time = $6,
             end_time = $7,
             image_url = $8,
             price = $9,
             contact_info = $10,
             capacity = $11
         WHERE id = $12`,
        [
          nextName,
          updates.description !== undefined ? String(updates.description).trim() : fresh.description,
          updates.category !== undefined ? String(updates.category).trim() : fresh.category,
          updates.venue !== undefined ? String(updates.venue).trim() : fresh.venue,
          updates.eventDate !== undefined ? String(updates.eventDate).trim() : fresh.event_date,
          updates.startTime !== undefined ? String(updates.startTime).trim() : fresh.start_time,
          updates.endTime !== undefined ? String(updates.endTime).trim() : fresh.end_time,
          updates.imageUrl !== undefined ? String(updates.imageUrl).trim() : fresh.image_url,
          nextPrice,
          updates.contactInfo !== undefined ? String(updates.contactInfo).trim() : fresh.contact_info,
          nextCapacity,
          eventId,
        ]
      );

      const updated = await tx.query(
        `SELECT e.*, u.name AS organizer_name
         FROM events e
         JOIN users u ON u.id = e.organizer_id
         WHERE e.id = $1`,
        [eventId]
      );
      return formatEvent(updated.rows[0]);
    });
  }

  async deleteEvent({ eventId, actorId, actorRole, now = Date.now() }) {
    return this.db.withTransaction(async (tx) => {
      const evRes = await tx.query(`SELECT * FROM events WHERE id = $1 FOR UPDATE`, [eventId]);
      if (evRes.rowCount === 0) {
        throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
      }
      const existing = evRes.rows[0];
      if (actorRole !== 'ADMIN' && existing.organizer_id !== actorId) {
        throw new AppError(403, 'FORBIDDEN', 'You can only delete your own events');
      }

      await this.expireHoldsForEvent(tx, eventId, now);
      const freshRes = await tx.query(`SELECT * FROM events WHERE id = $1`, [eventId]);
      const fresh = freshRes.rows[0];

      if (Number(fresh.active_holds) > 0 || Number(fresh.confirmed_bookings) > 0) {
        throw new AppError(
          409,
          'EVENT_HAS_RESERVATIONS',
          'Cannot delete an event with active holds or confirmed bookings'
        );
      }

      await tx.query(`DELETE FROM event_seat_locks WHERE event_id = $1`, [eventId]);
      await tx.query(`DELETE FROM bookings WHERE event_id = $1`, [eventId]);
      await tx.query(`DELETE FROM holds WHERE event_id = $1`, [eventId]);
      await tx.query(`DELETE FROM events WHERE id = $1`, [eventId]);
      return { deleted: true, id: eventId };
    });
  }

  async listEvents({ category, city, search, now = Date.now() } = {}) {
    await this.sweepAllExpiredHolds(now);
    const conditions = [];
    const params = [];

    if (category && String(category).trim() && String(category).trim().toLowerCase() !== 'all') {
      params.push(String(category).trim().toLowerCase());
      conditions.push(`LOWER(e.category) = $${params.length}`);
    }
    if (city && String(city).trim() && String(city).trim().toLowerCase() !== 'all cities') {
      params.push(`%${String(city).trim().toLowerCase()}%`);
      const cp = `$${params.length}`;
      conditions.push(`(LOWER(e.city) LIKE ${cp} OR LOWER(e.venue) LIKE ${cp})`);
    }
    if (search && String(search).trim()) {
      const term = `%${String(search).trim().toLowerCase()}%`;
      params.push(term);
      const p = `$${params.length}`;
      conditions.push(
        `(LOWER(e.name) LIKE ${p} OR LOWER(e.venue) LIKE ${p} OR LOWER(e.city) LIKE ${p} OR LOWER(e.description) LIKE ${p} OR LOWER(e.category) LIKE ${p})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await this.db.query(
      `SELECT e.*, u.name AS organizer_name
       FROM events e
       JOIN users u ON u.id = e.organizer_id
       ${whereClause}
       ORDER BY e.created_at DESC`,
      params
    );
    return res.rows.map(formatEvent);
  }

  async getEventBookings({ eventId, actorId, actorRole, now = Date.now() }) {
    await this.sweepAllExpiredHolds(now);
    const evRes = await this.db.query(`SELECT * FROM events WHERE id = $1`, [eventId]);
    if (evRes.rowCount === 0) {
      throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
    }
    if (actorRole !== 'ADMIN' && evRes.rows[0].organizer_id !== actorId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only view bookings for your own events');
    }
    const bookingsRes = await this.db.query(
      `SELECT b.*, u.name AS user_name, u.email AS user_email
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       WHERE b.event_id = $1
       ORDER BY b.created_at DESC`,
      [eventId]
    );
    return bookingsRes.rows.map((row) => ({
      ...formatBooking(row),
      user_name: row.user_name,
      user_email: row.user_email,
    }));
  }

  async getAdminAnalyticsAndBookings(now = Date.now()) {
    await this.sweepAllExpiredHolds(now);
    const bookingsRes = await this.db.query(
      `SELECT b.*, e.name AS event_name, e.venue AS event_venue, e.event_date AS event_date,
              u.name AS user_name, u.email AS user_email
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       JOIN users u ON u.id = b.user_id
       ORDER BY b.created_at DESC`
    );
    const holdsRes = await this.db.query(
      `SELECT h.*, e.name AS event_name, u.name AS user_name, u.email AS user_email
       FROM holds h
       JOIN events e ON e.id = h.event_id
       JOIN users u ON u.id = h.user_id
       ORDER BY h.created_at DESC`
    );
    return {
      bookings: bookingsRes.rows.map((r) => ({
        ...formatBooking(r),
        user_name: r.user_name,
        user_email: r.user_email,
      })),
      holds: holdsRes.rows.map((r) => ({
        ...formatHold(r),
        user_name: r.user_name,
        user_email: r.user_email,
      })),
    };
  }

  async getEvent(eventId, now = Date.now()) {
    return this.db.withTransaction(async (tx) => {
      const lockRes = await tx.query(
        `SELECT id FROM events WHERE id = $1 FOR UPDATE`,
        [eventId]
      );
      if (lockRes.rowCount === 0) {
        throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
      }
      await this.expireHoldsForEvent(tx, eventId, now);
      const res = await tx.query(
        `SELECT e.*, u.name AS organizer_name
         FROM events e
         JOIN users u ON u.id = e.organizer_id
         WHERE e.id = $1`,
        [eventId]
      );
      const locksRes = await tx.query(
        `SELECT seat_number, status FROM event_seat_locks WHERE event_id = $1 ORDER BY seat_number ASC`,
        [eventId]
      );
      const held = [];
      const confirmed = [];
      for (const l of locksRes.rows) {
        if (l.status === 'CONFIRMED') confirmed.push(Number(l.seat_number));
        else held.push(Number(l.seat_number));
      }
      return formatEvent(res.rows[0], { held, confirmed });
    });
  }

  /**
   * G1 + G2: Places a short-lived hold on `seats` (or explicit `seatNumbers`) for `eventId`.
   * Uses row lock + conditional UPDATE + event_seat_locks PK (event_id, seat_number).
   */
  async createHold({ eventId, userId, seats, seatNumbers, ttlSeconds, now = Date.now() }) {
    const explicitSeats = Array.isArray(seatNumbers) ? [...new Set(seatNumbers.map(Number))] : null;
    const parsedSeats = explicitSeats ? explicitSeats.length : Number(seats);

    if (!Number.isInteger(parsedSeats) || parsedSeats <= 0) {
      throw new AppError(400, 'INVALID_INPUT', 'Seats must be a positive integer');
    }
    const ttl = ttlSeconds !== undefined ? Number(ttlSeconds) : this.defaultHoldTtlSeconds;
    if (!Number.isFinite(ttl) || ttl <= 0 || ttl > 86400) {
      throw new AppError(400, 'INVALID_INPUT', 'TTL must be between 1 and 86400 seconds');
    }

    return this.db.withTransaction(async (tx) => {
      const eventRes = await tx.query(
        `SELECT id, capacity, active_holds, confirmed_bookings
         FROM events
         WHERE id = $1
         FOR UPDATE`,
        [eventId]
      );
      if (eventRes.rowCount === 0) {
        throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
      }
      const eventCapacity = Number(eventRes.rows[0].capacity);

      // G2: Lazy expiry of lapsed holds on this event before checking availability
      await this.expireHoldsForEvent(tx, eventId, now);

      let chosenSeats = [];
      const locksRes = await tx.query(
        `SELECT seat_number FROM event_seat_locks WHERE event_id = $1`,
        [eventId]
      );
      const takenSet = new Set(locksRes.rows.map((r) => Number(r.seat_number)));

      if (explicitSeats) {
        for (const s of explicitSeats) {
          if (!Number.isInteger(s) || s < 1 || s > eventCapacity) {
            throw new AppError(400, 'INVALID_SEAT', `Seat ${s} is out of range (1..${eventCapacity})`);
          }
          if (takenSet.has(s)) {
            throw new AppError(
              409,
              'SEAT_ALREADY_TAKEN',
              `Seat #${s} is already held or booked by another user`
            );
          }
        }
        chosenSeats = explicitSeats.sort((a, b) => a - b);
      } else {
        for (let s = 1; s <= eventCapacity && chosenSeats.length < parsedSeats; s += 1) {
          if (!takenSet.has(s)) chosenSeats.push(s);
        }
      }

      // G1: Conditional atomic UPDATE enforced by the database
      const updateRes = await tx.query(
        `UPDATE events
         SET active_holds = active_holds + $1
         WHERE id = $2
           AND (capacity - active_holds - confirmed_bookings) >= $1`,
        [parsedSeats, eventId]
      );

      if (updateRes.rowCount === 0 || chosenSeats.length < parsedSeats) {
        const currentRes = await tx.query(
          `SELECT capacity, active_holds, confirmed_bookings FROM events WHERE id = $1`,
          [eventId]
        );
        const cur = currentRes.rows[0];
        const available = Number(cur.capacity) - Number(cur.active_holds) - Number(cur.confirmed_bookings);
        throw new AppError(409, 'INSUFFICIENT_SEATS', `Not enough seats available (requested ${parsedSeats}, available ${available})`, {
          requested: parsedSeats,
          available,
        });
      }

      const holdId = crypto.randomUUID();
      const expiresAt = now + Math.round(ttl * 1000);
      await tx.query(
        `INSERT INTO holds (id, event_id, user_id, seats, seat_numbers, status, expires_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, 'ACTIVE', $6, $7, $7)`,
        [holdId, eventId, userId, parsedSeats, JSON.stringify(chosenSeats), expiresAt, now]
      );

      for (const seatNum of chosenSeats) {
        await tx.query(
          `INSERT INTO event_seat_locks (event_id, seat_number, hold_id, booking_id, user_id, status)
           VALUES ($1, $2, $3, NULL, $4, 'HELD')`,
          [eventId, seatNum, holdId, userId]
        );
      }

      const holdRes = await tx.query(`SELECT * FROM holds WHERE id = $1`, [holdId]);
      const updatedEventRes = await tx.query(
        `SELECT e.*, u.name AS organizer_name
         FROM events e
         JOIN users u ON u.id = e.organizer_id
         WHERE e.id = $1`,
        [eventId]
      );

      return {
        hold: formatHold(holdRes.rows[0]),
        event: formatEvent(updatedEventRes.rows[0]),
      };
    });
  }

  /**
   * G3 + G4: Confirms a hold into a booking idempotently (with QR payment details).
   */
  async confirmHold({
    holdId,
    userId,
    idempotencyKey,
    paymentMethod = 'QR',
    paymentRef,
    now = Date.now(),
  }) {
    if (!idempotencyKey || typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) {
      throw new AppError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header or idempotencyKey is required');
    }
    const cleanKey = idempotencyKey.trim();

    return this.db.withTransaction(async (tx) => {
      // Fast-path idempotency check
      const existingKeyRes = await tx.query(
        `SELECT hold_id, response_status, response_body
         FROM idempotency_keys
         WHERE user_id = $1 AND idempotency_key = $2`,
        [userId, cleanKey]
      );
      if (existingKeyRes.rowCount > 0) {
        const record = existingKeyRes.rows[0];
        if (record.hold_id !== holdId) {
          throw new AppError(409, 'IDEMPOTENCY_KEY_CONFLICT', 'Idempotency key already used for a different hold');
        }
        return {
          status: Number(record.response_status),
          body: JSON.parse(record.response_body),
          idempotentReplay: true,
        };
      }

      // Lock the hold row
      const holdRes = await tx.query(
        `SELECT * FROM holds WHERE id = $1 FOR UPDATE`,
        [holdId]
      );
      if (holdRes.rowCount === 0) {
        throw new AppError(404, 'HOLD_NOT_FOUND', 'Hold not found');
      }
      const hold = holdRes.rows[0];

      // G4: Owner-only enforcement
      if (hold.user_id !== userId) {
        throw new AppError(403, 'FORBIDDEN', 'You do not have permission to confirm this hold');
      }

      // Re-check idempotency_keys AFTER acquiring row lock
      const recheckKeyRes = await tx.query(
        `SELECT hold_id, response_status, response_body
         FROM idempotency_keys
         WHERE user_id = $1 AND idempotency_key = $2`,
        [userId, cleanKey]
      );
      if (recheckKeyRes.rowCount > 0) {
        const record = recheckKeyRes.rows[0];
        if (record.hold_id !== holdId) {
          throw new AppError(409, 'IDEMPOTENCY_KEY_CONFLICT', 'Idempotency key already used for a different hold');
        }
        return {
          status: Number(record.response_status),
          body: JSON.parse(record.response_body),
          idempotentReplay: true,
        };
      }

      // Lock event row & expire lapsed holds
      const evPriceRes = await tx.query(`SELECT id, price FROM events WHERE id = $1 FOR UPDATE`, [hold.event_id]);
      await this.expireHoldsForEvent(tx, hold.event_id, now);

      // Re-read hold after expiry sweep
      const freshHoldRes = await tx.query(`SELECT * FROM holds WHERE id = $1`, [holdId]);
      const freshHold = freshHoldRes.rows[0];

      if (freshHold.status === 'EXPIRED') {
        throw new AppError(409, 'HOLD_EXPIRED', 'Hold has expired and seats were released');
      }
      if (freshHold.status !== 'ACTIVE') {
        throw new AppError(409, 'HOLD_NOT_ACTIVE', `Hold cannot be confirmed because its status is ${freshHold.status}`);
      }

      const seats = Number(freshHold.seats);
      const unitPrice = Number(evPriceRes.rows[0]?.price || 0);
      const totalAmount = Number((seats * unitPrice).toFixed(2));
      const finalPayRef = paymentRef || `TIX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

      // Transition hold ACTIVE -> CONFIRMED
      const holdUpdate = await tx.query(
        `UPDATE holds
         SET status = 'CONFIRMED', updated_at = $1
         WHERE id = $2 AND status = 'ACTIVE'`,
        [now, holdId]
      );
      if (holdUpdate.rowCount === 0) {
        throw new AppError(409, 'HOLD_NOT_ACTIVE', 'Hold is no longer active');
      }

      // Move seats from active_holds to confirmed_bookings atomically
      await tx.query(
        `UPDATE events
         SET active_holds = active_holds - $1,
             confirmed_bookings = confirmed_bookings + $1
         WHERE id = $2`,
        [seats, freshHold.event_id]
      );

      const bookingId = crypto.randomUUID();
      await tx.query(
        `UPDATE event_seat_locks
         SET status = 'CONFIRMED', booking_id = $1
         WHERE hold_id = $2`,
        [bookingId, holdId]
      );

      await tx.query(
        `INSERT INTO bookings (id, hold_id, event_id, user_id, seats, seat_numbers, amount, payment_method, payment_ref, payment_status, status, idempotency_key, created_at, cancelled_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'PAID', 'CONFIRMED', $10, $11, NULL)`,
        [
          bookingId,
          holdId,
          freshHold.event_id,
          userId,
          seats,
          freshHold.seat_numbers || '[]',
          totalAmount,
          String(paymentMethod || 'QR'),
          finalPayRef,
          cleanKey,
          now,
        ]
      );

      const bookingRes = await tx.query(`SELECT * FROM bookings WHERE id = $1`, [bookingId]);
      const eventRes = await tx.query(
        `SELECT e.*, u.name AS organizer_name
         FROM events e
         JOIN users u ON u.id = e.organizer_id
         WHERE e.id = $1`,
        [freshHold.event_id]
      );

      const responseBody = {
        booking: formatBooking(bookingRes.rows[0]),
        event: formatEvent(eventRes.rows[0]),
      };

      await tx.query(
        `INSERT INTO idempotency_keys (user_id, idempotency_key, hold_id, response_status, response_body, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, cleanKey, holdId, 201, JSON.stringify(responseBody), now]
      );

      return {
        status: 201,
        body: responseBody,
        idempotentReplay: false,
      };
    });
  }

  /**
   * G4 + G5: Cancels an active hold and returns seats to inventory.
   */
  async cancelHold({ holdId, userId, now = Date.now() }) {
    return this.db.withTransaction(async (tx) => {
      const holdRes = await tx.query(`SELECT * FROM holds WHERE id = $1 FOR UPDATE`, [holdId]);
      if (holdRes.rowCount === 0) {
        throw new AppError(404, 'HOLD_NOT_FOUND', 'Hold not found');
      }
      const hold = holdRes.rows[0];

      if (hold.user_id !== userId) {
        throw new AppError(403, 'FORBIDDEN', 'You do not have permission to cancel this hold');
      }

      await tx.query(`SELECT id FROM events WHERE id = $1 FOR UPDATE`, [hold.event_id]);
      await this.expireHoldsForEvent(tx, hold.event_id, now);

      const freshHoldRes = await tx.query(`SELECT * FROM holds WHERE id = $1`, [holdId]);
      const freshHold = freshHoldRes.rows[0];

      if (freshHold.status === 'EXPIRED') {
        throw new AppError(409, 'HOLD_EXPIRED', 'Hold has already expired');
      }
      if (freshHold.status !== 'ACTIVE') {
        throw new AppError(409, 'HOLD_NOT_ACTIVE', `Hold cannot be cancelled because its status is ${freshHold.status}`);
      }

      const seats = Number(freshHold.seats);
      await tx.query(`DELETE FROM event_seat_locks WHERE hold_id = $1`, [holdId]);
      await tx.query(
        `UPDATE holds SET status = 'CANCELLED', updated_at = $1 WHERE id = $2 AND status = 'ACTIVE'`,
        [now, holdId]
      );
      await tx.query(
        `UPDATE events SET active_holds = active_holds - $1 WHERE id = $2`,
        [seats, freshHold.event_id]
      );

      const updatedHoldRes = await tx.query(`SELECT * FROM holds WHERE id = $1`, [holdId]);
      const updatedEventRes = await tx.query(
        `SELECT e.*, u.name AS organizer_name
         FROM events e
         JOIN users u ON u.id = e.organizer_id
         WHERE e.id = $1`,
        [freshHold.event_id]
      );

      return {
        hold: formatHold(updatedHoldRes.rows[0]),
        event: formatEvent(updatedEventRes.rows[0]),
      };
    });
  }

  /**
   * G4 + G5: Cancels a confirmed booking and returns seats to inventory.
   */
  async cancelBooking({ bookingId, userId, now = Date.now() }) {
    return this.db.withTransaction(async (tx) => {
      const bookingRes = await tx.query(`SELECT * FROM bookings WHERE id = $1 FOR UPDATE`, [bookingId]);
      if (bookingRes.rowCount === 0) {
        throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
      }
      const booking = bookingRes.rows[0];

      if (booking.user_id !== userId) {
        throw new AppError(403, 'FORBIDDEN', 'You do not have permission to cancel this booking');
      }

      if (booking.status !== 'CONFIRMED') {
        throw new AppError(409, 'BOOKING_ALREADY_CANCELLED', 'Booking is already cancelled');
      }

      await tx.query(`SELECT id FROM events WHERE id = $1 FOR UPDATE`, [booking.event_id]);
      await this.expireHoldsForEvent(tx, booking.event_id, now);

      const seats = Number(booking.seats);
      const updateRes = await tx.query(
        `UPDATE bookings
         SET status = 'CANCELLED', payment_status = 'REFUNDED', cancelled_at = $1
         WHERE id = $2 AND status = 'CONFIRMED'`,
        [now, bookingId]
      );
      if (updateRes.rowCount === 0) {
        throw new AppError(409, 'BOOKING_ALREADY_CANCELLED', 'Booking is already cancelled');
      }

      await tx.query(`DELETE FROM event_seat_locks WHERE booking_id = $1 OR hold_id = $2`, [
        bookingId,
        booking.hold_id,
      ]);

      await tx.query(
        `UPDATE events SET confirmed_bookings = confirmed_bookings - $1 WHERE id = $2`,
        [seats, booking.event_id]
      );

      const updatedBookingRes = await tx.query(`SELECT * FROM bookings WHERE id = $1`, [bookingId]);
      const updatedEventRes = await tx.query(
        `SELECT e.*, u.name AS organizer_name
         FROM events e
         JOIN users u ON u.id = e.organizer_id
         WHERE e.id = $1`,
        [booking.event_id]
      );

      return {
        booking: formatBooking(updatedBookingRes.rows[0]),
        event: formatEvent(updatedEventRes.rows[0]),
      };
    });
  }

  async getUserHoldsAndBookings(userId, now = Date.now()) {
    await this.sweepAllExpiredHolds(now);

    const holdsRes = await this.db.query(
      `SELECT h.*, e.name AS event_name, e.venue AS event_venue, e.event_date AS event_date, e.price AS event_price
       FROM holds h
       JOIN events e ON e.id = h.event_id
       WHERE h.user_id = $1
       ORDER BY h.created_at DESC`,
      [userId]
    );

    const bookingsRes = await this.db.query(
      `SELECT b.*, e.name AS event_name, e.venue AS event_venue, e.event_date AS event_date
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.user_id = $1
       ORDER BY b.created_at DESC`,
      [userId]
    );

    return {
      holds: holdsRes.rows.map(formatHold),
      bookings: bookingsRes.rows.map(formatBooking),
    };
  }

  /**
   * G5: Verifies ledger reconciliation for an event.
   */
  async reconcileEvent(eventId, now = Date.now()) {
    return this.db.withTransaction(async (tx) => {
      const eventRes = await tx.query(`SELECT * FROM events WHERE id = $1 FOR UPDATE`, [eventId]);
      if (eventRes.rowCount === 0) {
        throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found');
      }
      await this.expireHoldsForEvent(tx, eventId, now);

      const freshEventRes = await tx.query(`SELECT * FROM events WHERE id = $1`, [eventId]);
      const event = formatEvent(freshEventRes.rows[0]);

      const activeHoldsSumRes = await tx.query(
        `SELECT COALESCE(SUM(seats), 0) AS total
         FROM holds
         WHERE event_id = $1 AND status = 'ACTIVE' AND expires_at > $2`,
        [eventId, now]
      );
      const confirmedBookingsSumRes = await tx.query(
        `SELECT COALESCE(SUM(seats), 0) AS total
         FROM bookings
         WHERE event_id = $1 AND status = 'CONFIRMED'`,
        [eventId]
      );

      const ledgerActiveHolds = Number(activeHoldsSumRes.rows[0].total);
      const ledgerConfirmedBookings = Number(confirmedBookingsSumRes.rows[0].total);
      const reconciled =
        event.active_holds === ledgerActiveHolds &&
        event.confirmed_bookings === ledgerConfirmedBookings &&
        event.available === event.capacity - ledgerActiveHolds - ledgerConfirmedBookings &&
        event.available >= 0;

      return {
        event_id: event.id,
        capacity: event.capacity,
        active_holds: event.active_holds,
        confirmed_bookings: event.confirmed_bookings,
        available: event.available,
        ledger_active_holds: ledgerActiveHolds,
        ledger_confirmed_bookings: ledgerConfirmedBookings,
        reconciled,
      };
    });
  }
}

module.exports = { BookingService };
