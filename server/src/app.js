const express = require('express');

// Builds the Express app without starting a server. Tests can then send
// requests to the app directly, and each test can have its own fresh copy.
function createApp() {
  const app = express();

  // Don't tell visitors which framework we use.
  app.disable('x-powered-by');

  return app;
}

module.exports = { createApp };
