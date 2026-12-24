const express = require('express');
const { AppError } = require('../../lib/errors');
const { screenshotUpload } = require('../middleware/screenshot-upload');
const { validate } = require('../middleware/validate');
const { reportId, submitMessage, submitScreenshot } = require('../schemas/analysis');

const HOUR_MS = 60 * 60 * 1000;

function analysisRoutes({ analysis, reports, limiter }) {
  const router = express.Router();
  const submitLimit = limiter('submit', { limit: 20, windowMs: HOUR_MS });
  const readLimit = limiter('read', { limit: 600, windowMs: HOUR_MS / 4 });

  function accepted(res, id) {
    res.status(202).location(`/api/analysis/${id}`).json({ id, status: 'QUEUED' });
  }

  router.post('/', submitLimit, validate('body', submitMessage), async (req, res) => {
    accepted(res, await analysis.submit(req.valid.body, req.log));
  });

  router.post(
    '/screenshot',
    submitLimit,
    screenshotUpload,
    validate('body', submitScreenshot),
    async (req, res) => {
      const input = { ...req.valid.body, screenshot: req.file.buffer };
      accepted(res, await analysis.submit(input, req.log));
    },
  );

  // The frontend asks this repeatedly until the analysis is finished.
  router.get('/:id', readLimit, validate('params', reportId), async (req, res) => {
    const status = await reports.getStatus(req.valid.params.id);
    if (!status) throw new AppError(404, 'REPORT_NOT_FOUND', 'This report does not exist.');
    res.set('Cache-Control', 'no-store').json(status);
  });

  return router;
}

module.exports = { analysisRoutes };
