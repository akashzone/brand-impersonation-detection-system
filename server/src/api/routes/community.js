const express = require('express');
const { validate } = require('../middleware/validate');
const { communityReport, correction, entityQuery } = require('../schemas/community');

const HOUR_MS = 60 * 60 * 1000;

function communityRoutes({ community, limiter }) {
  const router = express.Router();
  const writeLimit = limiter('community', { limit: 10, windowMs: HOUR_MS });
  const searchLimit = limiter('search', { limit: 60, windowMs: HOUR_MS / 4 });

  router.post('/reports', writeLimit, validate('body', communityReport), async (req, res) => {
    await community.report(req.valid.body, req.ip);
    res.status(201).json({ status: 'SUBMITTED' });
  });

  // POST, because a reported email address must not end up in a web address.
  router.post('/search', searchLimit, validate('body', entityQuery), async (req, res) => {
    res.set('Cache-Control', 'no-store').json(await community.search(req.valid.body));
  });

  router.post('/corrections', writeLimit, validate('body', correction), async (req, res) => {
    await community.requestCorrection(req.valid.body);
    res.status(201).json({ status: 'SUBMITTED' });
  });

  return router;
}

module.exports = { communityRoutes };
