const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const { errorHandler } = require('./api/middleware/error-handler');
const { notFound } = require('./api/middleware/not-found');
const { requestLogger } = require('./api/middleware/request-logger');
const { healthRoutes } = require('./api/routes/health');

// Far more than a collaboration message needs, but small enough that large
// requests can't fill the server's memory.
const JSON_BODY_LIMIT = '100kb';

// Builds the Express app without starting a server. Tests can then send
// requests to the app directly, and each test can have its own fresh copy.
function createApp({ clientOrigin, logger, database, redis }) {
  const app = express();

  // First, so that every request is logged, including those rejected below.
  app.use(requestLogger(logger));

  // Adds security headers and removes the one that names our framework.
  // This API only returns data, so a browser never needs to load anything
  // from its responses or show them inside another page.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
    }),
  );

  // Lets our own frontend, and no other website, read responses in a browser.
  // Given as a list, so that other websites get no CORS permission at all.
  // This comes before the body reader so the frontend can read its errors too.
  app.use(cors({ origin: [clientOrigin] }));

  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use('/api/health', healthRoutes({ database, redis }));

  // These must stay last: Express runs middleware in the order it is added.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
