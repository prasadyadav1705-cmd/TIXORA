const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const { Database } = require('../src/db');
const { createApp } = require('../src/app');

describe('TIXORA Full Integration Suite (RBAC, Categories, Event CRUD & G1-G5)', () => {
  let db;
  let app;
  let authService;
  let bookingService;

  beforeEach(async () => {
    db = new Database({
      databaseUrl: process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || '',
      sqlitePath: ':memory:',
    });
    await db.init();
    const created = createApp({
      db,
      config: {
        jwtSecret: 'jest-test-secret',
        defaultHoldTtlSeconds: 120,
        sweeperIntervalMs: 60000,
      },
    });
    app = created.app;
    authService = created.authService;
    bookingService = created.bookingService;
  });

  afterEach(async () => {
    await db.close();
  });

  async function signupUser(name, email, extraBody = {}) {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ name, email, password: 'password123', confirmPassword: 'password123', ...extraBody });
    expect(res.status).toBe(201);
    return res.body;
  }

  async function seedAdmin(email = 'admin@tixora.com') {
    await authService.ensureAdminUser({ email, name: 'Admin', password: 'password123' });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'password123' });
    expect(res.status).toBe(200);
    return res.body;
  }

  async function createOrganiser(adminToken, name, email) {
    const u = await signupUser(name, email);
    const promo = await request(app)
      .patch(`/api/admin/users/${u.user.id}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'ORGANISER' });
    expect(promo.status).toBe(200);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'password123' });
    expect(login.status).toBe(200);
    return login.body;
  }

  async function createEvent(token, payload) {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);
    expect(res.status).toBe(201);
    return res.body.event;
  }

  async function assertReconciled(token, eventId) {
    const res = await request(app)
      .get(`/api/events/${eventId}/reconcile`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.reconciled).toBe(true);
    expect(res.body.available).toBe(
      res.body.capacity - res.body.active_holds - res.body.confirmed_bookings
    );
    return res.body;
  }

  test('Roles & Security: Public signup supports USER/ORGANISER (blocks ADMIN); Users cannot access admin or promote themselves', async () => {
    const admin = await seedAdmin();
    // Attempt to pass role: ADMIN on public signup -> forced to USER
    const attempt = await signupUser('Sneaky', 'sneaky@tixora.com', { role: 'ADMIN' });
    expect(attempt.user.role).toBe('USER');

    // Public signup as ORGANISER works
    const publicOrg = await signupUser('Public Org', 'puborg@tixora.com', { role: 'ORGANISER' });
    expect(publicOrg.user.role).toBe('ORGANISER');

    // User cannot create event
    const createDenied = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${attempt.token}`)
      .send({ name: 'Hack', capacity: 10 });
    expect(createDenied.status).toBe(403);

    // User cannot access admin routes
    const adminDenied = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${attempt.token}`);
    expect(adminDenied.status).toBe(403);

    // User cannot promote themselves
    const selfPromo = await request(app)
      .patch(`/api/admin/users/${attempt.user.id}/role`)
      .set('Authorization', `Bearer ${attempt.token}`)
      .send({ role: 'ADMIN' });
    expect(selfPromo.status).toBe(403);

    // Admin cannot change own role either
    const adminSelfPromo = await request(app)
      .patch(`/api/admin/users/${admin.user.id}/role`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ role: 'USER' });
    expect(adminSelfPromo.status).toBe(403);

    // Only three roles (ADMIN, ORGANISER, USER) are allowed; invalid roles rejected with 400
    const invalidRole = await request(app)
      .patch(`/api/admin/users/${attempt.user.id}/role`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ role: 'SUPERADMIN' });
    expect(invalidRole.status).toBe(400);

    // ORGANISER cannot access admin routes or promote users
    const org = await createOrganiser(admin.token, 'OrgSec', 'orgsec@tixora.com');
    const orgAdminDenied = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${org.token}`);
    expect(orgAdminDenied.status).toBe(403);

    const orgPromoDenied = await request(app)
      .patch(`/api/admin/users/${attempt.user.id}/role`)
      .set('Authorization', `Bearer ${org.token}`)
      .send({ role: 'ORGANISER' });
    expect(orgPromoDenied.status).toBe(403);
  });

  test('Event CRUD & RBAC: Admin & Organiser create, Organiser cannot edit other organiser event, Admin manages all', async () => {
    const admin = await seedAdmin();
    const org1 = await createOrganiser(admin.token, 'Org1', 'org1@tixora.com');
    const org2 = await createOrganiser(admin.token, 'Org2', 'org2@tixora.com');

    const evAdmin = await createEvent(admin.token, {
      name: 'Admin Gala',
      category: 'Conferences',
      venue: 'Main Hall',
      capacity: 20,
      price: 49,
    });
    const evOrg1 = await createEvent(org1.token, {
      name: 'Indie Night',
      category: 'Music',
      venue: 'Club Echo',
      capacity: 15,
      price: 25,
    });

    expect(evAdmin.price).toBe(49);
    expect(evOrg1.organizer_id).toBe(org1.user.id);

    // Org2 cannot edit Org1's event
    const forbiddenEdit = await request(app)
      .put(`/api/events/${evOrg1.id}`)
      .set('Authorization', `Bearer ${org2.token}`)
      .send({ name: 'Hijacked' });
    expect(forbiddenEdit.status).toBe(403);

    // Org1 can edit own event
    const okEdit = await request(app)
      .put(`/api/events/${evOrg1.id}`)
      .set('Authorization', `Bearer ${org1.token}`)
      .send({ name: 'Indie Night Live', capacity: 25 });
    expect(okEdit.status).toBe(200);
    expect(okEdit.body.event.name).toBe('Indie Night Live');

    // Admin can edit and delete any event
    const adminEdit = await request(app)
      .put(`/api/events/${evOrg1.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ venue: 'Grand Arena' });
    expect(adminEdit.status).toBe(200);
    expect(adminEdit.body.event.venue).toBe('Grand Arena');

    const adminDelete = await request(app)
      .delete(`/api/events/${evAdmin.id}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminDelete.status).toBe(200);
  });

  test('Categories: Music & Sports filtering returns only matching DB events and new events appear immediately', async () => {
    const admin = await seedAdmin();
    const org = await createOrganiser(admin.token, 'Org', 'cat_org@tixora.com');
    const user = await signupUser('Fan', 'fan@tixora.com');

    await createEvent(org.token, { name: 'Jazz Fest', category: 'Music', capacity: 30 });
    await createEvent(org.token, { name: 'City Marathon', category: 'Sports', capacity: 100 });

    const musicRes = await request(app)
      .get('/api/events?category=Music')
      .set('Authorization', `Bearer ${user.token}`);
    expect(musicRes.status).toBe(200);
    expect(musicRes.body.events.length).toBe(1);
    expect(musicRes.body.events[0].name).toBe('Jazz Fest');

    const sportsRes = await request(app)
      .get('/api/events?category=Sports')
      .set('Authorization', `Bearer ${user.token}`);
    expect(sportsRes.status).toBe(200);
    expect(sportsRes.body.events.length).toBe(1);
    expect(sportsRes.body.events[0].name).toBe('City Marathon');
  });

  test('Persistence: Events persist across database/server restarts', async () => {
    const tmpFile = path.join(os.tmpdir(), `tixora-persist-${Date.now()}.db`);
    try {
      const db1 = new Database({ sqlitePath: tmpFile });
      await db1.init();
      const app1 = createApp({ db: db1, config: { jwtSecret: 's', defaultHoldTtlSeconds: 120, sweeperIntervalMs: 60000 } });
      await app1.authService.ensureAdminUser({ email: 'p_admin@tixora.com', name: 'Admin', password: 'password123' });
      const login1 = await request(app1.app).post('/api/auth/login').send({ email: 'p_admin@tixora.com', password: 'password123' });
      await request(app1.app)
        .post('/api/events')
        .set('Authorization', `Bearer ${login1.body.token}`)
        .send({ name: 'Persistent Concert', category: 'Music', capacity: 42 });
      await db1.close();

      // Reopen DB in a fresh app instance
      const db2 = new Database({ sqlitePath: tmpFile });
      await db2.init();
      const app2 = createApp({ db: db2, config: { jwtSecret: 's', defaultHoldTtlSeconds: 120, sweeperIntervalMs: 60000 } });
      const login2 = await request(app2.app).post('/api/auth/login').send({ email: 'p_admin@tixora.com', password: 'password123' });
      const list = await request(app2.app).get('/api/events').set('Authorization', `Bearer ${login2.body.token}`);
      expect(list.body.events.some((e) => e.name === 'Persistent Concert')).toBe(true);
      await db2.close();
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  test('G1 Test 1: Capacity 1 with 20 simultaneous hold requests -> exactly 1 succeeds', async () => {
    const admin = await seedAdmin();
    const org = await createOrganiser(admin.token, 'Org', 'g1a@tixora.com');
    const event = await createEvent(org.token, { name: 'Last Seat Show', capacity: 1 });
    const users = await Promise.all(
      Array.from({ length: 20 }, (_, i) => signupUser(`U${i}`, `t1_u${i}@test.com`))
    );

    const results = await Promise.all(
      users.map((u) =>
        request(app)
          .post('/api/holds')
          .set('Authorization', `Bearer ${u.token}`)
          .send({ eventId: event.id, seatCount: 1 })
      )
    );

    expect(results.filter((r) => r.status === 201).length).toBe(1);
    expect(results.filter((r) => r.status === 409).length).toBe(19);
    await assertReconciled(org.token, event.id);
  }, 15000);

  test('G1 Test 2: Capacity 10 with 100 simultaneous hold requests -> exactly 10 succeed', async () => {
    const admin = await seedAdmin();
    const org = await createOrganiser(admin.token, 'Org', 'g1b@tixora.com');
    const event = await createEvent(org.token, { name: 'Popular Bus', capacity: 10 });
    const users = await Promise.all(
      Array.from({ length: 10 }, (_, i) => signupUser(`U${i}`, `t2_u${i}@test.com`))
    );

    const results = await Promise.all(
      Array.from({ length: 100 }, (_, i) =>
        request(app)
          .post('/api/holds')
          .set('Authorization', `Bearer ${users[i % users.length].token}`)
          .send({ eventId: event.id, seatCount: 1 })
      )
    );

    expect(results.filter((r) => r.status === 201).length).toBe(10);
    expect(results.filter((r) => r.status === 409).length).toBe(90);
    await assertReconciled(org.token, event.id);
  }, 15000);

  test('G2 Test 3: Hold expiration releases inventory', async () => {
    const admin = await seedAdmin();
    const org = await createOrganiser(admin.token, 'Org', 'g2@tixora.com');
    const user = await signupUser('User', 'u3@test.com');
    const event = await createEvent(org.token, { name: 'Expiring Workshop', capacity: 5 });

    const holdRes = await request(app)
      .post('/api/holds')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ eventId: event.id, seatCount: 3, ttlSeconds: 1 });
    expect(holdRes.status).toBe(201);

    await new Promise((r) => setTimeout(r, 1150));
    const rec = await assertReconciled(user.token, event.id);
    expect(rec.active_holds).toBe(0);
    expect(rec.available).toBe(5);
  });

  test('G3 Test 4: Confirm same hold 10 times with same idempotency key -> 1 booking', async () => {
    const admin = await seedAdmin();
    const org = await createOrganiser(admin.token, 'Org', 'g3@tixora.com');
    const user = await signupUser('User', 'u4@test.com');
    const event = await createEvent(org.token, { name: 'Idempotent Gala', capacity: 10 });

    const holdRes = await request(app)
      .post('/api/holds')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ eventId: event.id, seatCount: 2 });

    const confirms = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post(`/api/holds/${holdRes.body.hold.id}/confirm`)
          .set('Authorization', `Bearer ${user.token}`)
          .set('Idempotency-Key', 'idem-key-10x')
      )
    );

    expect(confirms.every((c) => c.status === 201)).toBe(true);
    expect(new Set(confirms.map((c) => c.body.booking.id)).size).toBe(1);
    const rec = await assertReconciled(user.token, event.id);
    expect(rec.confirmed_bookings).toBe(2);
  });

  test('G4 & G5 Tests 5-9: Ownership, double-cancel, and concurrent expiration vs confirmation race', async () => {
    const admin = await seedAdmin();
    const org = await createOrganiser(admin.token, 'Org', 'g45@tixora.com');
    const userA = await signupUser('User A', 'a@test.com');
    const userB = await signupUser('User B', 'b@test.com');
    const event = await createEvent(org.token, { name: 'Race & Auth Show', capacity: 6 });

    const holdB = await request(app)
      .post('/api/holds')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ eventId: event.id, seatCount: 2 });

    // User A cannot confirm User B hold
    const hijackConfirm = await request(app)
      .post(`/api/holds/${holdB.body.hold.id}/confirm`)
      .set('Authorization', `Bearer ${userA.token}`)
      .set('Idempotency-Key', 'hijack');
    expect(hijackConfirm.status).toBe(403);

    // User B confirms
    const okConfirm = await request(app)
      .post(`/api/holds/${holdB.body.hold.id}/confirm`)
      .set('Authorization', `Bearer ${userB.token}`)
      .set('Idempotency-Key', 'ok-b');
    expect(okConfirm.status).toBe(201);

    // User A cannot cancel User B booking
    const hijackCancel = await request(app)
      .post(`/api/bookings/${okConfirm.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(hijackCancel.status).toBe(403);

    // Cancel twice -> released once
    const c1 = await request(app)
      .post(`/api/bookings/${okConfirm.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(c1.status).toBe(200);
    const c2 = await request(app)
      .post(`/api/bookings/${okConfirm.body.booking.id}/cancel`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(c2.status).toBe(409);

    // Race expiration vs confirmation
    const holdRace = await request(app)
      .post('/api/holds')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ eventId: event.id, seatCount: 2, ttlSeconds: 1 });
    await new Promise((r) => setTimeout(r, 1020));
    const [, raceConfirm] = await Promise.all([
      bookingService.sweepAllExpiredHolds(),
      request(app)
        .post(`/api/holds/${holdRace.body.hold.id}/confirm`)
        .set('Authorization', `Bearer ${userA.token}`)
        .set('Idempotency-Key', 'race-1'),
    ]);
    expect([201, 409]).toContain(raceConfirm.status);
    await assertReconciled(org.token, event.id);
  });

  test('Per-Seat Locking & QR Payment: User B cannot select User A held/confirmed seats; payment details recorded', async () => {
    const admin = await seedAdmin();
    const org = await createOrganiser(admin.token, 'OrgSeats', 'orgseats@tixora.com');
    const userA = await signupUser('User A', 'sa@tixora.com');
    const userB = await signupUser('User B', 'sb@tixora.com');
    const event = await createEvent(org.token, { name: 'Seat Picker Concert', capacity: 10, price: 40 });

    // User A holds seats [2, 5]
    const holdA = await request(app)
      .post('/api/holds')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ eventId: event.id, seatNumbers: [2, 5] });
    expect(holdA.status).toBe(201);
    expect(holdA.body.hold.seat_numbers).toEqual([2, 5]);

    // User B cannot hold overlapping seat [5, 6]
    const conflictB = await request(app)
      .post('/api/holds')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ eventId: event.id, seatNumbers: [5, 6] });
    expect(conflictB.status).toBe(409);
    expect(conflictB.body.error.code).toBe('SEAT_ALREADY_TAKEN');

    // User A confirms with QR payment
    const confirmA = await request(app)
      .post(`/api/holds/${holdA.body.hold.id}/confirm`)
      .set('Authorization', `Bearer ${userA.token}`)
      .set('Idempotency-Key', 'qr-seat-confirm-1')
      .send({ paymentMethod: 'QR', paymentRef: 'TIX-QR-TEST' });
    expect(confirmA.status).toBe(201);
    expect(confirmA.body.booking.amount).toBe(80);
    expect(confirmA.body.booking.payment_method).toBe('QR');
    expect(confirmA.body.booking.payment_ref).toBe('TIX-QR-TEST');
    expect(confirmA.body.booking.payment_status).toBe('PAID');

    // Event details show confirmed_seats [2, 5]
    const det = await request(app)
      .get(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(det.status).toBe(200);
    expect(det.body.event.confirmed_seats).toEqual([2, 5]);

    // User B still cannot select seat [2], but can select [1, 3]
    const stillBlocked = await request(app)
      .post('/api/holds')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ eventId: event.id, seatNumbers: [2] });
    expect(stillBlocked.status).toBe(409);

    const okB = await request(app)
      .post('/api/holds')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ eventId: event.id, seatNumbers: [1, 3] });
    expect(okB.status).toBe(201);
  });

  test('Google Auth: status endpoint and loginOrCreateGoogleUser creates USER, preserves role, and blocks SUSPENDED', async () => {
    const statusRes = await request(app).get('/api/auth/google/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.configured).toBe(false);

    // First Google sign-in creates USER
    const g1 = await authService.loginOrCreateGoogleUser({
      email: 'google.fan@tixora.com',
      name: 'Google Fan',
    });
    expect(g1.user.role).toBe('USER');
    expect(g1.token).toBeTruthy();

    // Repeat Google sign-in returns same user
    const g2 = await authService.loginOrCreateGoogleUser({
      email: 'google.fan@tixora.com',
      name: 'Google Fan',
    });
    expect(g2.user.id).toBe(g1.user.id);

    // Suspended user cannot sign in via Google
    const admin = await seedAdmin();
    await request(app)
      .patch(`/api/admin/users/${g1.user.id}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'SUSPENDED' });

    await expect(
      authService.loginOrCreateGoogleUser({ email: 'google.fan@tixora.com', name: 'Google Fan' })
    ).rejects.toMatchObject({ status: 403, code: 'ACCOUNT_SUSPENDED' });
  });

  test('City Filtering, Live Race Tester & Gate E-Ticket Verifier', async () => {
    const admin = await seedAdmin();
    const org = await createOrganiser(admin.token, 'CityOrg', 'cityorg@tixora.com');
    const user = await signupUser('CityUser', 'cityuser@tixora.com');

    await createEvent(org.token, { name: 'Hyd Show', category: 'Concert', city: 'Hyderabad', venue: 'Shilpakala', capacity: 10 });
    await createEvent(org.token, { name: 'Blr Tech', category: 'Technology', city: 'Bengaluru', venue: 'TechPlex', capacity: 10 });

    const hydRes = await request(app).get('/api/events?city=Hyderabad').set('Authorization', `Bearer ${user.token}`);
    expect(hydRes.status).toBe(200);
    expect(hydRes.body.events.length).toBe(1);
    expect(hydRes.body.events[0].name).toBe('Hyd Show');

    // Live 10x Race Tester
    const raceRes = await request(app).post('/api/tester/race').set('Authorization', `Bearer ${org.token}`);
    expect(raceRes.status).toBe(200);
    expect(raceRes.body.wins).toBe(1);
    expect(raceRes.body.rejections).toBe(9);
    expect(raceRes.body.reconciled).toBe(true);

    // Gate E-Ticket Verifier
    const hold = await request(app)
      .post('/api/holds')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ eventId: hydRes.body.events[0].id, seatNumbers: [1] });
    const conf = await request(app)
      .post(`/api/holds/${hold.body.hold.id}/confirm`)
      .set('Authorization', `Bearer ${user.token}`)
      .set('Idempotency-Key', 'gate-verify-1');
    const verify = await request(app).get(`/api/bookings/${conf.body.booking.id}/verify`);
    expect(verify.status).toBe(200);
    expect(verify.body.valid).toBe(true);
    expect(verify.body.ticket.event_name).toBe('Hyd Show');
  });
});
