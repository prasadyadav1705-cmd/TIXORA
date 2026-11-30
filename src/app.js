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

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  // Event routes
  app.get('/api/events', requireAuth, asyncHandler(async (req, res) => {
    const events = await bookingService.listEvents({
      category: req.query.category,
      search: req.query.q ?? req.query.search,
    });
    res.json({ events });
  }));

  app.post('/api/events', requireAuth, requireRole('ORGANISER', 'ADMIN'), asyncHandler(async (req, res) => {
    const {
      name,
      description,
      category,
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
