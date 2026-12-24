const { pipeline } = require('node:stream/promises');
const { createReportPdf } = require('../services/report-pdf');

async function sendPdf(res, report, readScreenshot) {
  const pictures = [];
  for (const { id, url } of report.screenshots) {
    const image = await readScreenshot(id);
    if (image) pictures.push({ url, image });
  }
  res.set('Cache-Control', 'no-store').attachment('report.pdf').type('application/pdf');
  await pipeline(createReportPdf(report, pictures), res);
}

module.exports = { sendPdf };
