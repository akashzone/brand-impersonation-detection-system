const express = require('express');
const { AppError } = require('../../lib/errors');
const { validate } = require('../middleware/validate');
const { sharedReport, sharedScreenshot } = require('../schemas/analysis');
const { sendPdf } = require('../send-pdf');

const QUARTER_HOUR_MS = 15 * 60 * 1000;

// Reading a report through a share link. The token is in the body and never in
// the address, so it doesn't end up in logs or in the browser's history.
function sharedRoutes({ shares, limiter }) {
  const router = express.Router();

  router.use(limiter('shared', { limit: 100, windowMs: QUARTER_HOUR_MS }), (_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
    next();
  });

  router.post('/', validate('body', sharedReport), async (req, res) => {
    res.json(await shares.read(req.valid.body.token));
  });

  router.post('/screenshot', validate('body', sharedScreenshot), async (req, res) => {
    const { token, screenshotId } = req.valid.body;
    const image = await shares.readScreenshot(token, screenshotId);
    if (!image) throw new AppError(404, 'REPORT_NOT_FOUND', 'This picture does not exist.');
    res.type('image/jpeg').send(image);
  });

  router.post('/pdf', validate('body', sharedReport), async (req, res) => {
    const { token } = req.valid.body;
    const report = await shares.read(token);
    await sendPdf(res, report, (id) => shares.readScreenshot(token, id));
  });

  return router;
}

module.exports = { sharedRoutes };
