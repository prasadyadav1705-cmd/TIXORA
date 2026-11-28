const test = require('node:test');
const assert = require('node:assert/strict');
const { Database } = require('../src/db');
const { createApp } = require('../src/app');

async function startTestServer() {
  const db = new Database({ sqlitePath: ':memory:' });
  await db.init();
  const config = {
    jwtSecret: 'test-secret',
    defaultHoldTtlSeconds: 120,
    sweeperIntervalMs: 60000,
  };
  const { app, bookingService } = createApp({ db, config });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  async function req(path, { method = 'GET', token, headers = {}, body } = {}) {
    const h = { 'Content-Type': 'application/json', ...headers };
    if (token) h.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: h,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }

  async function signupUser(name, email, password = 'password123', role = 'ORGANISER') {
    const res = await req('/api/auth/signup', {
      method: 'POST',
      body: { name, email, password, role },
    });
    assert.equal(res.status, 201);
    return res.data;
  }

  return {
    db,
    bookingService,
    req,
    signupUser,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      await db.close();
    },
  };
}

test('Auth: signup, duplicate rejection, login, and protected routes', async () => {
  const ctx = await startTestServer();
  try {
    const unauth = await ctx.req('/api/events');
    assert.equal(unauth.status, 401);

    const { token } = await ctx.signupUser('Alice', 'alice@example.com');
    const dup = await ctx.req('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Alice2', email: 'alice@example.com', password: 'password123' },
    });
    assert.equal(dup.status, 409);

    const badLogin = await ctx.req('/api/auth/login', {
      method: 'POST',
      body: { email: 'alice@example.com', password: 'wrong' },
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await ctx.req('/api/auth/login', {
      method: 'POST',
      body: { email: 'alice@example.com', password: 'password123' },
    });
    assert.equal(goodLogin.status, 200);
    assert.ok(goodLogin.data.token);

    const me = await ctx.req('/api/auth/me', { token });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, 'alice@example.com');

    // Confirm password mismatch & invalid email validation
    const mismatch = await ctx.req('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Bob', email: 'bob@example.com', password: 'password123', confirmPassword: 'other' },
    });
    assert.equal(mismatch.status, 400);

    const badEmail = await ctx.req('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Bob', email: 'not-an-email', password: 'password123', confirmPassword: 'password123' },
    });
    assert.equal(badEmail.status, 400);

    const emptyLogin = await ctx.req('/api/auth/login', {
      method: 'POST',
      body: { email: '  ', password: '' },
    });
    assert.equal(emptyLogin.status, 400);
  } finally {
    await ctx.close();
  }
});

test('G1: No oversell under high concurrency (30 concurrent requests for 5 seats)', async () => {
  const ctx = await startTestServer();
  try {
    const organizer = await ctx.signupUser('Org', 'org@example.com');
    const users = await Promise.all(
      Array.from({ length: 10 }, (_, i) => ctx.signupUser(`User${i}`, `u${i}@example.com`))
    );

    const evRes = await ctx.req('/api/events', {
      method: 'POST',
      token: organizer.token,
      body: { name: 'Rush Concert', capacity: 5 },
    });
    assert.equal(evRes.status, 201);
    const eventId = evRes.data.event.id;

    // Fire 30 concurrent hold requests for 1 seat each
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        ctx.req(`/api/events/${eventId}/holds`, {
          method: 'POST',
          token: users[i % users.length].token,
          body: { seats: 1 },
        })
      )
    );

    const succeeded = results.filter((r) => r.status === 201);
    const rejected = results.filter((r) => r.status === 409);

    assert.equal(succeeded.length, 5, 'Exactly 5 holds must succeed');
    assert.equal(rejected.length, 25, 'Exactly 25 holds must be rejected with 409');

    const reconcile = await ctx.req(`/api/events/${eventId}/reconcile`, { token: organizer.token });
    assert.equal(reconcile.status, 200);
    assert.equal(reconcile.data.active_holds, 5);
    assert.equal(reconcile.data.confirmed_bookings, 0);
    assert.equal(reconcile.data.available, 0);
    assert.equal(reconcile.data.reconciled, true);
  } finally {
    await ctx.close();
  }
});

test('G1: Multi-seat contention on last seats never oversells', async () => {
  const ctx = await startTestServer();
  try {
    const u1 = await ctx.signupUser('U1', 'u1@example.com');
    const u2 = await ctx.signupUser('U2', 'u2@example.com');

    const evRes = await ctx.req('/api/events', {
      method: 'POST',
      token: u1.token,
      body: { name: 'Bus 101', capacity: 3 },
    });
    const eventId = evRes.data.event.id;

    const [r1, r2] = await Promise.all([
      ctx.req(`/api/events/${eventId}/holds`, { method: 'POST', token: u1.token, body: { seats: 2 } }),
      ctx.req(`/api/events/${eventId}/holds`, { method: 'POST', token: u2.token, body: { seats: 2 } }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    const reconcile = await ctx.req(`/api/events/${eventId}/reconcile`, { token: u1.token });
    assert.equal(reconcile.data.active_holds, 2);
    assert.equal(reconcile.data.available, 1);
    assert.equal(reconcile.data.reconciled, true);
  } finally {
    await ctx.close();
  }
});

test('G2: Holds release themselves after TTL expires', async () => {
  const ctx = await startTestServer();
  try {
    const u1 = await ctx.signupUser('U1', 'u1@example.com');
    const evRes = await ctx.req('/api/events', {
      method: 'POST',
      token: u1.token,
      body: { name: 'Workshop', capacity: 4 },
    });
    const eventId = evRes.data.event.id;

    const holdRes = await ctx.req(`/api/events/${eventId}/holds`, {
      method: 'POST',
      token: u1.token,
      body: { seats: 3, ttlSeconds: 1 },
    });
    assert.equal(holdRes.status, 201);
    assert.equal(holdRes.data.event.available, 1);
    const holdId = holdRes.data.hold.id;

    // Wait for TTL to lapse
    await new Promise((r) => setTimeout(r, 1200));

    // Lazy expiry on read should release the 3 seats
    const evAfter = await ctx.req(`/api/events/${eventId}`, { token: u1.token });
    assert.equal(evAfter.status, 200);
    assert.equal(evAfter.data.event.available, 4);
    assert.equal(evAfter.data.event.active_holds, 0);

    // Confirming an expired hold must fail
    const confirmExpired = await ctx.req(`/api/holds/${holdId}/confirm`, {
      method: 'POST',
      token: u1.token,
      headers: { 'Idempotency-Key': 'expired-key-1' },
    });
    assert.equal(confirmExpired.status, 409);
    assert.equal(confirmExpired.data.error.code, 'HOLD_EXPIRED');

    const reconcile = await ctx.req(`/api/events/${eventId}/reconcile`, { token: u1.token });
    assert.equal(reconcile.data.reconciled, true);
  } finally {
    await ctx.close();
  }
});

test('G3: Confirm is idempotent under sequential and concurrent retries', async () => {
  const ctx = await startTestServer();
  try {
    const u1 = await ctx.signupUser('U1', 'u1@example.com');
    const evRes = await ctx.req('/api/events', {
      method: 'POST',
      token: u1.token,
      body: { name: 'Idempotent Conf', capacity: 10 },
    });
    const eventId = evRes.data.event.id;

    const hold1 = await ctx.req(`/api/events/${eventId}/holds`, {
      method: 'POST',
      token: u1.token,
      body: { seats: 2 },
    });
    const hold2 = await ctx.req(`/api/events/${eventId}/holds`, {
      method: 'POST',
      token: u1.token,
      body: { seats: 1 },
    });

    // Missing Idempotency-Key is rejected
    const noKey = await ctx.req(`/api/holds/${hold1.data.hold.id}/confirm`, {
      method: 'POST',
      token: u1.token,
    });
    assert.equal(noKey.status, 400);

    // Concurrent retries with the exact same Idempotency-Key
    const retries = await Promise.all(
      Array.from({ length: 5 }, () =>
        ctx.req(`/api/holds/${hold1.data.hold.id}/confirm`, {
          method: 'POST',
          token: u1.token,
          headers: { 'Idempotency-Key': 'confirm-hold-1' },
        })
      )
    );

    for (const r of retries) {
      assert.equal(r.status, 201);
      assert.equal(r.data.booking.id, retries[0].data.booking.id);
    }

    // Sequential retry returns exact same booking with idempotentReplay: true
    const seqRetry = await ctx.req(`/api/holds/${hold1.data.hold.id}/confirm`, {
      method: 'POST',
      token: u1.token,
      headers: { 'Idempotency-Key': 'confirm-hold-1' },
    });
    assert.equal(seqRetry.status, 201);
    assert.equal(seqRetry.data.booking.id, retries[0].data.booking.id);
    assert.equal(seqRetry.data.idempotentReplay, true);

    // Reusing same key on a different hold is rejected
    const conflictKey = await ctx.req(`/api/holds/${hold2.data.hold.id}/confirm`, {
      method: 'POST',
      token: u1.token,
      headers: { 'Idempotency-Key': 'confirm-hold-1' },
    });
    assert.equal(conflictKey.status, 409);
    assert.equal(conflictKey.data.error.code, 'IDEMPOTENCY_KEY_CONFLICT');

    const reconcile = await ctx.req(`/api/events/${eventId}/reconcile`, { token: u1.token });
    assert.equal(reconcile.data.confirmed_bookings, 2);
    assert.equal(reconcile.data.active_holds, 1);
    assert.equal(reconcile.data.available, 7);
    assert.equal(reconcile.data.reconciled, true);
  } finally {
    await ctx.close();
  }
});

test('G4: Owners only — other users cannot confirm or cancel holds/bookings', async () => {
  const ctx = await startTestServer();
  try {
    const owner = await ctx.signupUser('Owner', 'owner@example.com');
    const attacker = await ctx.signupUser('Attacker', 'attacker@example.com');

    const evRes = await ctx.req('/api/events', {
      method: 'POST',
      token: owner.token,
      body: { name: 'Private Show', capacity: 5 },
    });
    const eventId = evRes.data.event.id;

    const holdRes = await ctx.req(`/api/events/${eventId}/holds`, {
      method: 'POST',
      token: owner.token,
      body: { seats: 2 },
    });
    const holdId = holdRes.data.hold.id;

    const attackerConfirm = await ctx.req(`/api/holds/${holdId}/confirm`, {
      method: 'POST',
      token: attacker.token,
      headers: { 'Idempotency-Key': 'attack-1' },
    });
    assert.equal(attackerConfirm.status, 403);

    const attackerCancelHold = await ctx.req(`/api/holds/${holdId}/cancel`, {
      method: 'POST',
      token: attacker.token,
    });
    assert.equal(attackerCancelHold.status, 403);

    const ownerConfirm = await ctx.req(`/api/holds/${holdId}/confirm`, {
      method: 'POST',
      token: owner.token,
      headers: { 'Idempotency-Key': 'owner-1' },
    });
    assert.equal(ownerConfirm.status, 201);
    const bookingId = ownerConfirm.data.booking.id;

    const attackerCancelBooking = await ctx.req(`/api/bookings/${bookingId}/cancel`, {
      method: 'POST',
      token: attacker.token,
    });
    assert.equal(attackerCancelBooking.status, 403);
  } finally {
    await ctx.close();
  }
});

test('G5: Cancel hold and cancel booking restore seats and books reconcile', async () => {
  const ctx = await startTestServer();
  try {
    const u1 = await ctx.signupUser('U1', 'u1@example.com');
    const evRes = await ctx.req('/api/events', {
      method: 'POST',
      token: u1.token,
      body: { name: 'Reconcile Event', capacity: 10 },
    });
    const eventId = evRes.data.event.id;

    const h1 = await ctx.req(`/api/events/${eventId}/holds`, {
      method: 'POST',
      token: u1.token,
      body: { seats: 3 },
    });
    const h2 = await ctx.req(`/api/events/${eventId}/holds`, {
      method: 'POST',
      token: u1.token,
      body: { seats: 4 },
    });

    // Cancel h1 (3 seats)
    const cancelH1 = await ctx.req(`/api/holds/${h1.data.hold.id}/cancel`, {
      method: 'POST',
      token: u1.token,
    });
    assert.equal(cancelH1.status, 200);
    assert.equal(cancelH1.data.event.available, 6);

    // Confirm h2 (4 seats)
    const confirmH2 = await ctx.req(`/api/holds/${h2.data.hold.id}/confirm`, {
      method: 'POST',
      token: u1.token,
      headers: { 'Idempotency-Key': 'rec-1' },
    });
    assert.equal(confirmH2.status, 201);
    assert.equal(confirmH2.data.event.confirmed_bookings, 4);
    assert.equal(confirmH2.data.event.available, 6);

    // Cancel booking from h2 (4 seats)
    const cancelB2 = await ctx.req(`/api/bookings/${confirmH2.data.booking.id}/cancel`, {
      method: 'POST',
      token: u1.token,
    });
    assert.equal(cancelB2.status, 200);
    assert.equal(cancelB2.data.event.confirmed_bookings, 0);
    assert.equal(cancelB2.data.event.available, 10);

    const reconcile = await ctx.req(`/api/events/${eventId}/reconcile`, { token: u1.token });
    assert.equal(reconcile.data.reconciled, true);
    assert.equal(reconcile.data.available, 10);
  } finally {
    await ctx.close();
  }
});
