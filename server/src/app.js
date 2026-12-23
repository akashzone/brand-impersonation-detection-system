const express = require('express');
const { errorHandler } = require('./api/middleware/error-handler');
const { notFound } = require('./api/middleware/not-found');

// Builds the Express app without starting a server. Tests can then send
// requests to the app directly, and each test can have its own fresh copy.
function createApp() {
  const app = express();

  // Don't tell visitors which framework we use.
  app.disable('x-powered-by');

  // These must stay last: Express runs middleware in the order it is added.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
