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

  // Seed default ADMIN user if none exists yet
  await authService.ensureAdminUser({
    email: process.env.ADMIN_EMAIL || 'admin@tixora.com',
    name: process.env.ADMIN_NAME || 'TIXORA Admin',
    password: process.env.ADMIN_PASSWORD || 'Admin@123456',
  });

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
