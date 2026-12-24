const { createApp } = require('./app');
const { loadEnv } = require('./config/env');
const { createDatabase } = require('./lib/database');
const { createLogger } = require('./lib/logger');
const { createRedis } = require('./lib/redis');

const SHUTDOWN_TIMEOUT_MS = 10_000;

// Stop straight away if a setting is wrong, instead of failing later.
function loadEnvOrExit() {
  try {
    return loadEnv();
  } catch (error) {
    // Plain text, because the logger needs these settings before it can start.
    console.error(error.message);
    process.exit(1);
  }
}

const env = loadEnvOrExit();
const { HOST, PORT } = env;
const logger = createLogger({ level: env.LOG_LEVEL });

// The API starts even if these are down. GET /api/health then reports it.
const database = createDatabase(env.DATABASE_URL);
const redis = createRedis(env.REDIS_URL, logger);

// Open connections would keep the process running after it should have ended.
async function closeConnections() {
  redis.disconnect();
  await database.$disconnect();
}

const app = createApp({ clientOrigin: env.CLIENT_ORIGIN, logger, database, redis });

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
