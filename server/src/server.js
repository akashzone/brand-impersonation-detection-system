const { createApp } = require('./app');
const { loadEnv } = require('./config/env');

const SHUTDOWN_TIMEOUT_MS = 10_000;

// Stop straight away if a setting is wrong, instead of failing later.
function loadEnvOrExit() {
  try {
    return loadEnv();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

const { HOST, PORT, CLIENT_ORIGIN } = loadEnvOrExit();

const server = createApp({ clientOrigin: CLIENT_ORIGIN }).listen(PORT, HOST, (error) => {
  // Express 5 also calls this when starting fails, e.g. if the port is in use.
  if (error) {
    console.error(`Could not start the API: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  console.log(`API listening on http://${HOST}:${PORT}`);
});

// Stop accepting new connections, but let requests in progress finish.
function shutDown(signal) {
  console.log(`${signal} received, shutting down`);

  server.close(() => console.log('API stopped'));

  // Don't wait forever for a stuck request. unref() lets the process exit
  // earlier if everything has already finished.
  setTimeout(() => {
    console.error('Shutdown took too long, forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();
}

// Ctrl+C sends SIGINT. Docker sends SIGTERM when it stops a container.
process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
