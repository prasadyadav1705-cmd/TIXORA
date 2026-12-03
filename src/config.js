require('dotenv').config();

module.exports = {
  port: parseInt(process.env.PORT || '3000', 10),
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
  databaseUrl: process.env.DATABASE_URL || '',
  sqlitePath: process.env.SQLITE_PATH || './data/booking.db',
  defaultHoldTtlSeconds: parseInt(process.env.DEFAULT_HOLD_TTL_SECONDS || '120', 10),
  sweeperIntervalMs: parseInt(process.env.SWEEPER_INTERVAL_MS || '5000', 10),
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  appBaseUrl: process.env.APP_BASE_URL || '',
};
