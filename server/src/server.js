const { createApp } = require('./app');
const { loadEnvOrExit } = require('./config/env');
const { createAnalysisQueue } = require('./jobs/analysis-queue');
const { createDatabase } = require('./lib/database');
const { createLogger } = require('./lib/logger');
const { createRedis } = require('./lib/redis');

const SHUTDOWN_TIMEOUT_MS = 10_000;

const env = loadEnvOrExit();
const { HOST, PORT } = env;
const logger = createLogger({ level: env.LOG_LEVEL });

// The API starts even if these are down. GET /api/health then reports it.
const database = createDatabase(env.DATABASE_URL);
const redis = createRedis(env.REDIS_URL, logger);
const queue = createAnalysisQueue(redis);

// Open connections would keep the process running after it should have ended.
async function closeConnections() {
  redis.disconnect();
  await database.$disconnect();
}

if (!env.SOURCE_HASH_SECRET) {
  logger.warn(
    'SOURCE_HASH_SECRET is not set: repeated community reports are found until a restart',
  );
}

const app = createApp({
  clientOrigin: env.CLIENT_ORIGIN,
  logger,
  database,
  redis,
  queue,
  rateLimitRedis: redis,
  sourceHashSecret: env.SOURCE_HASH_SECRET,
  trustedProxies: env.TRUSTED_PROXIES,
  retentionHours: env.REPORT_RETENTION_HOURS,
  secureCookies: env.NODE_ENV === 'production',
});

const server = app.listen(PORT, HOST, (error) => {
  // Express 5 also calls this when starting fails, e.g. if the port is in use.
  if (error) {
    logger.error({ err: error }, 'Could not start the API');
    process.exit(1);
  }
  logger.info(`API listening on http://${HOST}:${PORT}`);
});

// Stop accepting new connections, but let requests in progress finish.
function shutDown(signal) {
  logger.info(`${signal} received, shutting down`);

  // Requests in progress may still need the connections, so close those last.
  server.close(async () => {
    await closeConnections();
    logger.info('API stopped');
  });

  // Don't wait forever for a stuck request. unref() lets the process exit
  // earlier if everything has already finished.
  setTimeout(() => {
    logger.error('Shutdown took too long, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();
}

// Ctrl+C sends SIGINT. Docker sends SIGTERM when it stops a container.
process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
