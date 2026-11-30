const config = require('./config');
const { Database } = require('./db');
const { createApp } = require('./app');

async function main() {
  const db = new Database({
    databaseUrl: config.databaseUrl,
    sqlitePath: config.sqlitePath,
  });
  await db.init();

  const { app, authService, bookingService } = createApp({ db, config });

  // Seed default ADMIN, demo ORGANISER, demo USER, and sample events if empty
  await authService.ensureAdminUser({
    email: process.env.ADMIN_EMAIL || 'admin@tixora.com',
    name: process.env.ADMIN_NAME || 'TIXORA Admin',
    password: process.env.ADMIN_PASSWORD || 'Admin@123456',
  });

  let organiserUser = null;
  const orgCheck = await db.query(`SELECT id FROM users WHERE email = $1`, ['organiser@tixora.com']);
  if (orgCheck.rowCount === 0) {
    const createdOrg = await authService.signup({
      email: 'organiser@tixora.com',
      name: 'Maya Kapoor (Organiser)',
      password: 'Organiser@123456',
      role: 'ORGANISER',
    });
    organiserUser = createdOrg.user;
  } else {
    organiserUser = { id: orgCheck.rows[0].id };
  }

  const extraUsers = [
    { email: 'user@tixora.com', name: 'Rohan Sharma', password: 'User@123456', role: 'USER' },
    { email: 'priya@tixora.com', name: 'Priya Nair', password: 'User@123456', role: 'USER' },
    { email: 'arjun@tixora.com', name: 'Arjun Verma', password: 'User@123456', role: 'USER' },
  ];
  for (const u of extraUsers) {
    const check = await db.query(`SELECT id FROM users WHERE email = $1`, [u.email]);
    if (check.rowCount === 0) {
      await authService.signup(u);
    }
  }

  let secondOrg = null;
  const org2Check = await db.query(`SELECT id FROM users WHERE email = $1`, ['alex@tixora.com']);
  if (org2Check.rowCount === 0) {
    const created2 = await authService.signup({
      email: 'alex@tixora.com',
      name: 'Alex Rivera (Organiser)',
      password: 'Organiser@123456',
      role: 'ORGANISER',
    });
    secondOrg = created2.user;
  } else {
    secondOrg = { id: org2Check.rows[0].id };
  }

  // Seed 2 unique events per category (14 distinct events, 14 unique images) if missing in that category
  const catalogEvents = [
    {
      name: 'Midnight Synthwave Live',
      category: 'Music',
      venue: 'Skyline Amphitheatre',
      eventDate: '2026-12-12',
      startTime: '20:00',
      endTime: '23:30',
      price: 49,
      capacity: 40,
      imageUrl: 'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'music@tixora.com',
      description: 'An immersive electronic & synthwave night with live laser visuals.',
    },
    {
      name: 'Acoustic Sunset Sessions',
      category: 'Music',
      venue: 'Harborfront Pavilion',
      eventDate: '2026-12-15',
      startTime: '18:00',
      endTime: '21:00',
      price: 32,
      capacity: 30,
      imageUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'sessions@tixora.com',
      description: 'Intimate unplugged indie & folk performances by the water.',
    },
    {
      name: 'Hyderabad Indie Symphony Night',
      category: 'Concert',
      venue: 'Shilpakala Vedika, Hyderabad',
      eventDate: '2026-12-16',
      startTime: '19:30',
      endTime: '22:30',
      price: 55,
      capacity: 50,
      imageUrl: 'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'concerts@tixora.com',
      description: 'Live orchestral fusion concert with reserved acoustic seating.',
    },
    {
      name: 'Electric Arena World Tour',
      category: 'Concert',
      venue: 'Grand Royal Dome',
      eventDate: '2026-12-21',
      startTime: '20:30',
      endTime: '23:45',
      price: 89,
      capacity: 60,
      imageUrl: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'tour@tixora.com',
      description: 'Stadium-scale production with 360-degree stage lighting.',
    },
    {
      name: 'Premier Night T20 Derby',
      category: 'Sports',
      venue: 'National Cricket Stadium',
      eventDate: '2026-12-20',
      startTime: '18:30',
      endTime: '22:00',
      price: 35,
      capacity: 50,
      imageUrl: 'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'sports@tixora.com',
      description: 'Floodlit stadium clash with lower-bowl reserved seating.',
    },
    {
      name: 'Grand Slam Indoor Tennis Finals',
      category: 'Sports',
      venue: 'Metro Olympic Court',
      eventDate: '2026-12-23',
      startTime: '16:00',
      endTime: '20:00',
      price: 65,
      capacity: 36,
      imageUrl: 'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'tennis@tixora.com',
      description: 'Championship singles & doubles finals with courtside views.',
    },
    {
      name: 'AI & Systems Summit 2026',
      category: 'Technology',
      venue: 'TechPlex Convention Hall',
      eventDate: '2026-12-22',
      startTime: '09:30',
      endTime: '17:30',
      price: 99,
      capacity: 45,
      imageUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'summit@tixora.com',
      description: 'Keynotes on distributed systems, PostgreSQL locking, and AI engineering.',
    },
    {
      name: 'Cloud & DevOps Live Expo',
      category: 'Technology',
      venue: 'CyberHub Auditorium',
      eventDate: '2026-12-26',
      startTime: '10:00',
      endTime: '18:00',
      price: 59,
      capacity: 40,
      imageUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'devops@tixora.com',
      description: 'Deep dives into Kubernetes, edge compute, and zero-downtime deploys.',
    },
    {
      name: 'Full-Stack Concurrency Workshop',
      category: 'Workshops',
      venue: 'Innovation Lab 4B',
      eventDate: '2026-12-24',
      startTime: '10:00',
      endTime: '14:00',
      price: 29,
      capacity: 24,
      imageUrl: 'https://images.unsplash.com/photo-1515187029135-18ee286d815b?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'workshops@tixora.com',
      description: 'Hands-on seat-locking, transactions, and idempotency engineering lab.',
    },
    {
      name: 'UI/UX Motion Design Masterclass',
      category: 'Workshops',
      venue: 'Studio Loft 12',
      eventDate: '2026-12-29',
      startTime: '11:00',
      endTime: '15:30',
      price: 39,
      capacity: 20,
      imageUrl: 'https://images.unsplash.com/photo-1531403009284-440f080d1e12?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'design@tixora.com',
      description: 'Build interactive Framer Motion micro-interactions and glassmorphic UI.',
    },
    {
      name: 'Global Founders Conference',
      category: 'Conferences',
      venue: 'Emerald Ballroom',
      eventDate: '2026-12-27',
      startTime: '09:00',
      endTime: '18:00',
      price: 120,
      capacity: 36,
      imageUrl: 'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'founders@tixora.com',
      description: 'Connect with product leaders, startup founders, and investors.',
    },
    {
      name: 'Product & FinTech Leadership Forum',
      category: 'Conferences',
      venue: 'Marriott Grand Hall',
      eventDate: '2026-12-30',
      startTime: '09:30',
      endTime: '17:00',
      price: 85,
      capacity: 42,
      imageUrl: 'https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'fintech@tixora.com',
      description: 'Payments architecture, real-time ledgers, and scaling product teams.',
    },
    {
      name: 'Express Intercity Luxury Coach',
      category: 'Bus',
      venue: 'Central Terminal Gate 3',
      eventDate: '2026-12-28',
      startTime: '07:00',
      endTime: '13:00',
      price: 18,
      capacity: 32,
      imageUrl: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'transit@tixora.com',
      description: 'Non-stop AC luxury coach with guaranteed window & aisle seat numbers.',
    },
    {
      name: 'Overnight Coastal Sleeper Shuttle',
      category: 'Bus',
      venue: 'Bayview Bus Hub Platform 1',
      eventDate: '2026-12-31',
      startTime: '22:00',
      endTime: '06:00',
      price: 24,
      capacity: 28,
      imageUrl: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=1200&q=80',
      contactInfo: 'shuttle@tixora.com',
      description: 'Direct overnight express coach with reserved numbered berths.',
    },
  ];

  for (let i = 0; i < catalogEvents.length; i += 1) {
    const ev = catalogEvents[i];
    const exists = await db.query(`SELECT id FROM events WHERE LOWER(name) = LOWER($1)`, [ev.name]);
    if (exists.rowCount === 0) {
      const ownerId = i % 2 === 0 ? organiserUser.id : secondOrg.id;
      await bookingService.createEvent({ organizerId: ownerId, ...ev });
    }
  }

  // Background sweeper to release expired holds proactively (G2)
  const sweeperTimer = setInterval(async () => {
    try {
      await bookingService.sweepAllExpiredHolds();
    } catch (err) {
      console.error('[SweeperError]', err);
    }
  }, config.sweeperIntervalMs);
  sweeperTimer.unref();

  const server = app.listen(config.port, () => {
    console.log(
      `TIXORA server listening on http://localhost:${config.port} (db: ${db.isPostgres ? 'postgres' : 'sqlite'})`
    );
  });

  const shutdown = async () => {
    clearInterval(sweeperTimer);
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
