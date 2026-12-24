const { createApp } = require('./app');
const { loadEnv } = require('./config/env');
const { createLogger } = require('./lib/logger');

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

const { HOST, PORT, CLIENT_ORIGIN, LOG_LEVEL } = loadEnvOrExit();
const logger = createLogger({ level: LOG_LEVEL });

const server = createApp({ clientOrigin: CLIENT_ORIGIN, logger }).listen(PORT, HOST, (error) => {
  // Express 5 also calls this when starting fails, e.g. if the port is in use.
  if (error) {
    logger.error({ err: error }, 'Could not start the API');
    process.exitCode = 1;
    return;
  }
  logger.info(`API listening on http://${HOST}:${PORT}`);
});

// Stop accepting new connections, but let requests in progress finish.
function shutDown(signal) {
  logger.info(`${signal} received, shutting down`);

  server.close(() => logger.info('API stopped'));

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
