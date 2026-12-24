const express = require('express');
const { AppError } = require('../../lib/errors');
const { validate } = require('../middleware/validate');
const { reportId } = require('../schemas/analysis');

const QUARTER_HOUR_MS = 15 * 60 * 1000;

function reportRoutes({ reports, limiter }) {
  const router = express.Router();
  const readLimit = limiter('read', { limit: 600, windowMs: QUARTER_HOUR_MS });

  router.get('/:id', readLimit, validate('params', reportId), async (req, res) => {
    const report = await reports.getReport(req.valid.params.id);
    if (!report) {
      throw new AppError(404, 'REPORT_NOT_FOUND', 'This report does not exist or is not finished.');
    }
    res.set('Cache-Control', 'no-store').json(report);
  });

  return router;
}

module.exports = { reportRoutes };
