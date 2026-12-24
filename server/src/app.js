const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const { errorHandler } = require('./api/middleware/error-handler');
const { notFound } = require('./api/middleware/not-found');
const { requestLogger } = require('./api/middleware/request-logger');
const { createRateLimiters } = require('./api/middleware/rate-limit');
const { analysisRoutes } = require('./api/routes/analysis');
const { healthRoutes } = require('./api/routes/health');
const { reportRoutes } = require('./api/routes/reports');
const { createAnalysisService } = require('./services/analysis');
const { createReportService } = require('./services/reports');

// Far more than a collaboration message needs, but small enough that large
// requests can't fill the server's memory.
const JSON_BODY_LIMIT = '100kb';

// Builds the Express app without starting a server. Tests can then send
// requests to the app directly, and each test can have its own fresh copy.
//
// Without rateLimitRedis, request counts are kept in memory.
function createApp({ clientOrigin, logger, database, redis, queue, rateLimitRedis }) {
  const app = express();
  const limiter = createRateLimiters({ redis: rateLimitRedis });
  const reports = createReportService({ database });
  const analysis = createAnalysisService({ reports, queue });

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
  app.use('/api/analysis', analysisRoutes({ analysis, reports, limiter }));
  app.use('/api/reports', reportRoutes({ reports, limiter }));

  // These must stay last: Express runs middleware in the order it is added.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
