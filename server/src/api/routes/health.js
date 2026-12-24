const express = require('express');
const { checkHealth } = require('../../services/health');

// GET /api/health: 200 if the API can do its work, 503 if it can't.
function healthRoutes({ database, redis }) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    const { healthy, services } = await checkHealth({ database, redis, logger: req.log });

    // An old answer would be misleading, so nothing may store it.
    res.set('Cache-Control', 'no-store');
    res.status(healthy ? 200 : 503).json({ status: healthy ? 'ok' : 'unavailable', services });
  });

  return router;
}

module.exports = { healthRoutes };
