const express = require('express');
const { AppError } = require('../../lib/errors');
const { validate } = require('../middleware/validate');
const { reportId, screenshotId, shareReport } = require('../schemas/analysis');
const { sendPdf } = require('../send-pdf');

const QUARTER_HOUR_MS = 15 * 60 * 1000;

function reportRoutes({ reports, shares, limiter }) {
  const router = express.Router();
  const readLimit = limiter('read', { limit: 600, windowMs: QUARTER_HOUR_MS });

  router.get('/:id', readLimit, validate('params', reportId), async (req, res) => {
    const report = await reports.getReport(req.valid.params.id);
    if (!report) {
      throw new AppError(404, 'REPORT_NOT_FOUND', 'This report does not exist or is not finished.');
    }
    res.set('Cache-Control', 'no-store').json(report);
  });

  router.get('/:id/pdf', readLimit, validate('params', reportId), async (req, res) => {
    const { id } = req.valid.params;
    const report = await reports.getReport(id);
    if (!report) throw new AppError(404, 'REPORT_NOT_FOUND', 'This report does not exist.');
    await sendPdf(res, report, (screenshot) => reports.getScreenshot(id, screenshot));
  });

  router.post(
    '/:id/share-links',
    readLimit,
    validate('params', reportId),
    validate('body', shareReport),
    async (req, res) => {
      const link = await shares.create(req.valid.params.id, req.valid.body.days);
      res.status(201).set('Cache-Control', 'no-store').json(link);
    },
  );

  router.delete('/:id/share-links', readLimit, validate('params', reportId), async (req, res) => {
    await shares.revoke(req.valid.params.id);
    res.status(204).end();
  });

  // Visitors can delete their report before its time is over.
  router.delete('/:id', readLimit, validate('params', reportId), async (req, res) => {
    await reports.remove(req.valid.params.id);
    res.status(204).end();
  });

  router.get(
    '/:id/screenshots/:screenshotId',
    readLimit,
    validate('params', screenshotId),
    async (req, res) => {
      const { id, screenshotId: picture } = req.valid.params;
      const image = await reports.getScreenshot(id, picture);
      if (!image) throw new AppError(404, 'REPORT_NOT_FOUND', 'This picture does not exist.');
      res.set('Cache-Control', 'no-store').type('image/jpeg').send(image);
    },
  );

  return router;
}

module.exports = { reportRoutes };
