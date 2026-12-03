const crypto = require('crypto');
const path = require('path');
const express = require('express');
const { AuthService } = require('./services/authService');
const { BookingService } = require('./services/bookingService');
const { createAuthMiddleware, requireRole } = require('./middleware/auth');
const { AppError } = require('./utils/errors');

function createApp({ db, config }) {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const authService = new AuthService(db, config.jwtSecret);
  const bookingService = new BookingService(db, {
    defaultHoldTtlSeconds: config.defaultHoldTtlSeconds,
  });
  const requireAuth = createAuthMiddleware(authService);

  const asyncHandler = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

  // Health check
  app.get('/api/health', asyncHandler(async (req, res) => {
    await db.query('SELECT 1');
    res.json({
      ok: true,
      database: db.isPostgres ? 'postgres' : 'sqlite',
      timestamp: Date.now(),
    });
  }));

  // Auth routes
  const setAuthCookie = (res, token) => {
    res.cookie('seatlock_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  };

  app.post('/api/auth/signup', asyncHandler(async (req, res) => {
    const { email, name, password, confirmPassword, role } = req.body || {};
    const result = await authService.signup({ email, name, password, confirmPassword, role });
    setAuthCookie(res, result.token);
    res.status(201).json(result);
  }));

  app.post('/api/auth/login', asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};
    const result = await authService.login({ email, password });
    setAuthCookie(res, result.token);
    res.json(result);
  }));

  app.post('/api/auth/logout', (req, res) => {
    res.clearCookie('seatlock_token', { path: '/' });
    res.json({ ok: true });
  });

  // Google OAuth 2.0 routes
  const getBaseUrl = (req) => {
    if (config.appBaseUrl) return config.appBaseUrl.replace(/\/+$/, '');
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.get('host');
    return `${proto}://${host}`;
  };

  app.get('/api/auth/google/status', (req, res) => {
    res.json({
      configured: Boolean(config.googleClientId && config.googleClientSecret),
      demoEnabled: !config.googleClientId && process.env.NODE_ENV !== 'production',
    });
  });

  app.post('/api/auth/google/demo', asyncHandler(async (req, res) => {
    if (config.googleClientId || process.env.NODE_ENV === 'production') {
      throw new AppError(403, 'FORBIDDEN', 'Demo Google login is disabled when OAuth or production mode is active');
    }
    const { email, name } = req.body || {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const existing = await db.query(`SELECT role FROM users WHERE email = $1`, [normalizedEmail]);
    if (existing.rowCount > 0 && existing.rows[0].role !== 'USER') {
      throw new AppError(403, 'FORBIDDEN', 'Demo Google login can only be used for USER accounts');
    }
    const result = await authService.loginOrCreateGoogleUser({ email, name });
    setAuthCookie(res, result.token);
    res.json(result);
  }));

  app.get('/api/auth/google', (req, res) => {
    if (!config.googleClientId || !config.googleClientSecret) {
      return res.redirect('/?auth_error=' + encodeURIComponent('Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in environment variables.'));
    }
    const state = crypto.randomBytes(16).toString('hex');
    res.cookie('tixora_oauth_state', state, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 10 * 60 * 1000,
    });
    const redirectUri = `${getBaseUrl(req)}/api/auth/google/callback`;
    const params = new URLSearchParams({
      client_id: config.googleClientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      prompt: 'select_account',
      state,
    });
    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.get('/api/auth/google/callback', asyncHandler(async (req, res) => {
    const { code, state, error } = req.query;
    if (error) {
      return res.redirect('/?auth_error=' + encodeURIComponent(`Google Sign-In cancelled: ${error}`));
    }
    if (!code || !config.googleClientId || !config.googleClientSecret) {
      return res.redirect('/?auth_error=' + encodeURIComponent('Invalid Google OAuth callback.'));
    }

    const cookieHeader = req.headers.cookie || '';
    const stateMatch = cookieHeader.match(/(?:^|;\s*)tixora_oauth_state=([^;]+)/);
    const expectedState = stateMatch ? decodeURIComponent(stateMatch[1]) : null;
    res.clearCookie('tixora_oauth_state', { path: '/' });
    if (!expectedState || state !== expectedState) {
      return res.redirect('/?auth_error=' + encodeURIComponent('OAuth state verification failed. Please try again.'));
    }

    const redirectUri = `${getBaseUrl(req)}/api/auth/google/callback`;
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: config.googleClientId,
        client_secret: config.googleClientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return res.redirect('/?auth_error=' + encodeURIComponent('Failed to exchange Google authorization code.'));
    }
    const tokenData = await tokenRes.json();

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!profileRes.ok) {
      return res.redirect('/?auth_error=' + encodeURIComponent('Failed to fetch Google user profile.'));
    }
    const profile = await profileRes.json();

    try {
      const result = await authService.loginOrCreateGoogleUser({
        email: profile.email,
        name: profile.name,
      });
      setAuthCookie(res, result.token);
      return res.redirect(`/#google_token=${encodeURIComponent(result.token)}`);
    } catch (err) {
      return res.redirect('/?auth_error=' + encodeURIComponent(err.message || 'Google login failed'));
    }
  }));

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  // Event routes
  app.get('/api/events', requireAuth, asyncHandler(async (req, res) => {
    const events = await bookingService.listEvents({
      category: req.query.category,
      city: req.query.city,
      search: req.query.q ?? req.query.search,
    });
    res.json({ events });
  }));

  app.post('/api/events', requireAuth, requireRole('ORGANISER', 'ADMIN'), asyncHandler(async (req, res) => {
    const {
      name,
      description,
      category,
      city,
      venue,
      event_date,
      eventDate,
      start_time,
      startTime,
      end_time,
      endTime,
      image_url,
      imageUrl,
      price,
      contact_info,
      contactInfo,
      capacity,
    } = req.body || {};
    const event = await bookingService.createEvent({
      organizerId: req.user.id,
      name,
      description,
      category,
      city,
      venue,
      eventDate: event_date ?? eventDate ?? '',
      startTime: start_time ?? startTime ?? '',
      endTime: end_time ?? endTime ?? '',
      imageUrl: image_url ?? imageUrl ?? '',
      price: price ?? 0,
      contactInfo: contact_info ?? contactInfo ?? '',
      capacity,
    });
    res.status(201).json({ event });
  }));

  app.get('/api/events/:id', requireAuth, asyncHandler(async (req, res) => {
    const event = await bookingService.getEvent(req.params.id);
    res.json({ event });
  }));

  app.put('/api/events/:id', requireAuth, requireRole('ORGANISER', 'ADMIN'), asyncHandler(async (req, res) => {
    const body = req.body || {};
    const event = await bookingService.updateEvent({
      eventId: req.params.id,
      actorId: req.user.id,
      actorRole: req.user.role,
      updates: {
        name: body.name,
        description: body.description,
        category: body.category,
        venue: body.venue,
        eventDate: body.event_date ?? body.eventDate,
        startTime: body.start_time ?? body.startTime,
        endTime: body.end_time ?? body.endTime,
        imageUrl: body.image_url ?? body.imageUrl,
        price: body.price,
        contactInfo: body.contact_info ?? body.contactInfo,
        capacity: body.capacity,
      },
    });
    res.json({ event });
  }));

  app.delete('/api/events/:id', requireAuth, requireRole('ORGANISER', 'ADMIN'), asyncHandler(async (req, res) => {
    const result = await bookingService.deleteEvent({
      eventId: req.params.id,
      actorId: req.user.id,
      actorRole: req.user.role,
    });
    res.json(result);
  }));

  app.get('/api/events/:id/bookings', requireAuth, requireRole('ORGANISER', 'ADMIN'), asyncHandler(async (req, res) => {
    const bookings = await bookingService.getEventBookings({
      eventId: req.params.id,
      actorId: req.user.id,
      actorRole: req.user.role,
    });
    res.json({ bookings });
  }));

  // Admin routes
  app.get('/api/admin/users', requireAuth, requireRole('ADMIN'), asyncHandler(async (req, res) => {
    const users = await authService.listUsers();
    res.json({ users });
  }));

  app.patch('/api/admin/users/:id/role', requireAuth, requireRole('ADMIN'), asyncHandler(async (req, res) => {
    const user = await authService.updateUserRole({
      targetUserId: req.params.id,
      newRole: req.body?.role,
      actorUserId: req.user.id,
    });
    res.json({ user });
  }));

  app.patch('/api/admin/users/:id/status', requireAuth, requireRole('ADMIN'), asyncHandler(async (req, res) => {
    const user = await authService.updateUserStatus({
      targetUserId: req.params.id,
      newStatus: req.body?.status,
      actorUserId: req.user.id,
    });
    res.json({ user });
  }));

  app.get('/api/admin/bookings', requireAuth, requireRole('ADMIN'), asyncHandler(async (req, res) => {
    const data = await bookingService.getAdminAnalyticsAndBookings();
    res.json(data);
  }));

  app.get('/api/events/:id/reconcile', requireAuth, asyncHandler(async (req, res) => {
    const report = await bookingService.reconcileEvent(req.params.id);
    res.json(report);
  }));

  // Hold routes
  app.post('/api/holds', requireAuth, asyncHandler(async (req, res) => {
    const { eventId, seatCount, seats, seatNumbers, seat_numbers, ttlSeconds, ttl_seconds } = req.body || {};
    const result = await bookingService.createHold({
      eventId,
      userId: req.user.id,
      seats: seatCount ?? seats,
      seatNumbers: seatNumbers ?? seat_numbers,
      ttlSeconds: ttlSeconds ?? ttl_seconds,
    });
    res.status(201).json(result);
  }));

  app.post('/api/events/:id/holds', requireAuth, asyncHandler(async (req, res) => {
    const { seatCount, seats, seatNumbers, seat_numbers, ttlSeconds, ttl_seconds } = req.body || {};
    const result = await bookingService.createHold({
      eventId: req.params.id,
      userId: req.user.id,
      seats: seatCount ?? seats,
      seatNumbers: seatNumbers ?? seat_numbers,
      ttlSeconds: ttlSeconds ?? ttl_seconds,
    });
    res.status(201).json(result);
  }));

  app.post('/api/holds/:id/confirm', requireAuth, asyncHandler(async (req, res) => {
    const idempotencyKey = req.header('Idempotency-Key') || (req.body && req.body.idempotencyKey);
    const result = await bookingService.confirmHold({
      holdId: req.params.id,
      userId: req.user.id,
      idempotencyKey,
      paymentMethod: req.body?.paymentMethod || 'QR',
      paymentRef: req.body?.paymentRef,
    });
    res.status(result.status).json({
      ...result.body,
      idempotentReplay: result.idempotentReplay,
    });
  }));

  app.post('/api/holds/:id/cancel', requireAuth, asyncHandler(async (req, res) => {
    const result = await bookingService.cancelHold({
      holdId: req.params.id,
      userId: req.user.id,
    });
    res.json(result);
  }));

  // Booking routes
  app.post('/api/bookings/:id/cancel', requireAuth, asyncHandler(async (req, res) => {
    const result = await bookingService.cancelBooking({
      bookingId: req.params.id,
      userId: req.user.id,
    });
    res.json(result);
  }));

  app.get('/api/my-bookings', requireAuth, asyncHandler(async (req, res) => {
    const result = await bookingService.getUserHoldsAndBookings(req.user.id);
    res.json(result);
  }));

  // Gate E-Ticket Verifier
  app.get('/api/bookings/:id/verify', asyncHandler(async (req, res) => {
    const resDb = await db.query(
      `SELECT b.id, b.seats, b.seat_numbers, b.status, b.payment_status, b.payment_ref,
              e.name AS event_name, e.venue AS event_venue, e.event_date AS event_date,
              u.name AS attendee_name
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       JOIN users u ON u.id = b.user_id
       WHERE b.id = $1`,
      [req.params.id.trim()]
    );
    if (resDb.rowCount === 0) {
      return res.status(404).json({ valid: false, message: 'Ticket UUID not found' });
    }
    const row = resDb.rows[0];
    return res.json({
      valid: row.status === 'CONFIRMED',
      ticket: {
        id: row.id,
        status: row.status,
        payment_status: row.payment_status,
        event_name: row.event_name,
        event_venue: row.event_venue,
        event_date: row.event_date,
        attendee_name: row.attendee_name,
        seats: Number(row.seats),
      },
    });
  }));

  // Live G1-G5 Concurrency Race Tester (creates an isolated 1-seat event & fires 10 concurrent holds)
  app.post('/api/tester/race', requireAuth, asyncHandler(async (req, res) => {
    const benchEvent = await bookingService.createEvent({
      organizerId: req.user.id,
      name: `G1 Race Benchmark #${Math.floor(100 + Math.random() * 900)}`,
      category: 'Technology',
      city: 'Hyderabad',
      venue: 'Concurrency Stress Bench',
      price: 499,
      capacity: 1,
      description: 'Automated 10-thread concurrency race benchmark on a 1-seat event.',
    });

    const started = Date.now();
    const attempts = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        bookingService
          .createHold({
            eventId: benchEvent.id,
            userId: req.user.id,
            seats: 1,
            ttlSeconds: 30,
          })
          .then((r) => ({
            thread: idx + 1,
            status: 201,
            message: `201 Created — Lock acquired (Hold ${r.hold.id.slice(0, 8)})`,
          }))
          .catch((err) => ({
            thread: idx + 1,
            status: err.status || 409,
            message: `409 Conflict — Row lock rejection (${err.message})`,
          }))
      )
    );

    const wins = attempts.filter((a) => a.status === 201).length;
    const rejections = attempts.length - wins;
    const reconcile = await bookingService.reconcileEvent(benchEvent.id);

    res.json({
      eventId: benchEvent.id,
      eventName: benchEvent.name,
      durationMs: Date.now() - started,
      wins,
      rejections,
      reconciled: reconcile.reconciled,
      attempts: attempts.map((a) => ({
        ...a,
        file: 'src/services/bookingService.js',
        lineRange: 'L195-L245',
        code:
          a.status === 201
            ? `SELECT id, capacity FROM events WHERE id = $1 FOR UPDATE;\nUPDATE events SET active_holds = active_holds + $1\nWHERE id = $2 AND (capacity - active_holds - confirmed_bookings) >= $1;\n-- rowCount === 1 -> Hold acquired`
            : `UPDATE events SET active_holds = active_holds + $1\nWHERE id = $2 AND (capacity - active_holds - confirmed_bookings) >= $1;\n-- rowCount === 0 -> Rollback + 409 INSUFFICIENT_SEATS`,
      })),
    });
  }));

  // Full G1-G5 Interactive Verification Suite for Tester Drawer
  app.post('/api/tester/suite', requireAuth, asyncHandler(async (req, res) => {
    const traces = [];
    const ev = await bookingService.createEvent({
      organizerId: req.user.id,
      name: `G1-G5 Audit #${Math.floor(100 + Math.random() * 900)}`,
      category: 'Movies',
      city: 'Hyderabad',
      venue: 'Verification Bench',
      price: 25,
      capacity: 2,
    });

    // G1: 5 concurrent holds for capacity 2 -> 2 wins, 3 rejected
    const g1 = await Promise.all(
      Array.from({ length: 5 }, () =>
        bookingService
          .createHold({ eventId: ev.id, userId: req.user.id, seats: 1, ttlSeconds: 1 })
          .then((r) => ({ ok: true, id: r.hold.id }))
          .catch(() => ({ ok: false }))
      )
    );
    const g1Wins = g1.filter((x) => x.ok);
    traces.push({
      id: 'G1',
      guarantee: 'G1 — No Oversell',
      ok: g1Wins.length === 2,
      detail: `5 concurrent holds on 2-seat event -> ${g1Wins.length} succeeded, ${5 - g1Wins.length} rejected (409)`,
      file: 'src/services/bookingService.js',
      lineRange: 'L195-L245',
      code: `UPDATE events SET active_holds = active_holds + $1\nWHERE id = $2 AND (capacity - active_holds - confirmed_bookings) >= $1;\n-- Enforced by DB CHECK (active_holds + confirmed_bookings <= capacity)`,
    });

    // G3: Idempotent confirm on first hold
    const idemKey = `suite-idem-${Date.now()}`;
    const c1 = await bookingService.confirmHold({ holdId: g1Wins[0].id, userId: req.user.id, idempotencyKey: idemKey });
    const c2 = await bookingService.confirmHold({ holdId: g1Wins[0].id, userId: req.user.id, idempotencyKey: idemKey });
    traces.push({
      id: 'G3',
      guarantee: 'G3 — Idempotent Confirm',
      ok: c1.body.booking.id === c2.body.booking.id && c2.idempotentReplay === true,
      detail: `Retried confirm with key "${idemKey}" -> same booking ${c1.body.booking.id.slice(0, 8)} (replay=${c2.idempotentReplay})`,
      file: 'src/services/bookingService.js',
      lineRange: 'L280-L335',
      code: `SELECT hold_id, response_status, response_body FROM idempotency_keys\nWHERE user_id = $1 AND idempotency_key = $2;\n-- PRIMARY KEY (user_id, idempotency_key) prevents duplicate bookings`,
    });

    // G2: Wait for second hold to expire (1s TTL)
    await new Promise((r) => setTimeout(r, 1100));
    const swept = await bookingService.sweepAllExpiredHolds();
    const afterExp = await bookingService.getEvent(ev.id);
    traces.push({
      id: 'G2',
      guarantee: 'G2 — Auto Hold Expiry',
      ok: afterExp.active_holds === 0 && afterExp.available === 1,
      detail: `Expired 1s hold released seat back to inventory (swept=${swept}, available=${afterExp.available})`,
      file: 'src/services/bookingService.js',
      lineRange: 'L78-L108',
      code: `UPDATE holds SET status = 'EXPIRED', updated_at = $1\nWHERE event_id = $2 AND status = 'ACTIVE' AND expires_at <= $1;\nUPDATE events SET active_holds = active_holds - $1 WHERE id = $2;`,
    });

    // G4: Ownership guard
    let g4Blocked = false;
    try {
      await bookingService.cancelBooking({ bookingId: c1.body.booking.id, userId: 'unauthorized-user-id' });
    } catch (err) {
      g4Blocked = err.status === 403;
    }
    traces.push({
      id: 'G4',
      guarantee: 'G4 — Owner-Only Guard',
      ok: g4Blocked,
      detail: `Non-owner cancel attempt refused server-side with 403 FORBIDDEN`,
      file: 'src/services/bookingService.js',
      lineRange: 'L405-L420',
      code: `if (booking.user_id !== userId) {\n  throw new AppError(403, 'FORBIDDEN', 'You do not have permission to cancel this booking');\n}`,
    });

    // G5: Reconciliation
    const rec = await bookingService.reconcileEvent(ev.id);
    traces.push({
      id: 'G5',
      guarantee: 'G5 — Books Reconcile',
      ok: rec.reconciled === true,
      detail: `available (${rec.available}) = capacity (${rec.capacity}) - held (${rec.active_holds}) - booked (${rec.confirmed_bookings})`,
      file: 'src/services/bookingService.js',
      lineRange: 'L460-L498',
      code: `const reconciled = event.active_holds === ledgerActiveHolds &&\n  event.confirmed_bookings === ledgerConfirmedBookings &&\n  event.available === event.capacity - ledgerActiveHolds - ledgerConfirmedBookings;`,
    });

    res.json({ eventId: ev.id, traces });
  }));

  // Static frontend
  const publicDir = path.join(__dirname, '..', 'public');
  app.use(express.static(publicDir));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next(new AppError(404, 'NOT_FOUND', 'API route not found'));
    }
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  // Global error handler
  app.use((err, req, res, _next) => {
    if (err instanceof AppError) {
      return res.status(err.status).json({
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      });
    }
    console.error('[UnhandledError]', err);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred',
      },
    });
  });

  return { app, authService, bookingService };
}

module.exports = { createApp };
