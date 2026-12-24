const { createHash, randomBytes } = require('node:crypto');
const { AppError } = require('../lib/errors');
const { WITH_RESULTS, toPublicReport } = require('./reports');

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_LINKS = 10;
const MAX_DAYS = 7;

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

// Links that let someone else read a report for a limited time.
function createShareService({ database, retentionHours = 24, now = () => new Date() }) {
  async function findReport(token, include) {
    const link = await database.reportShareLink.findFirst({
      where: { tokenHash: hashToken(token), expiresAt: { gt: now() } },
      select: { expiresAt: true, report: { include } },
    });
    // The same answer for a wrong, an expired and a revoked link.
    if (!link || link.report.expiresAt <= now()) {
      throw new AppError(404, 'LINK_NOT_FOUND', 'This link is wrong or has expired.');
    }
    return link;
  }

  return {
    async create(reportId, days) {
      const report = await database.analysisReport.findFirst({
        where: { id: reportId, status: 'COMPLETED', expiresAt: { gt: now() } },
        select: { createdAt: true, expiresAt: true, _count: { select: { shareLinks: true } } },
      });
      if (!report) throw new AppError(404, 'REPORT_NOT_FOUND', 'This report does not exist.');
      if (report._count.shareLinks >= MAX_LINKS) {
        throw new AppError(409, 'TOO_MANY_LINKS', 'This report already has many links.');
      }

      // 256 random bits can't be guessed. Only the hash is stored, so a copy of
      // the database doesn't contain working links.
      const token = randomBytes(32).toString('base64url');
      // New links must not keep a report alive forever.
      const latest =
        report.createdAt.getTime() + retentionHours * 60 * 60 * 1000 + MAX_DAYS * DAY_MS;
      const expiresAt = new Date(Math.min(now().getTime() + days * DAY_MS, latest));
      await database.$transaction([
        database.reportShareLink.create({
          data: { reportId, tokenHash: hashToken(token), expiresAt },
        }),
        // Keep the report as long as its link.
        ...(expiresAt > report.expiresAt
          ? [database.analysisReport.update({ where: { id: reportId }, data: { expiresAt } })]
          : []),
      ]);
      return { token, expiresAt };
    },

    // Ends all links of a report. It is then deleted at its usual time again.
    async revoke(reportId) {
      await database.$transaction(async (transaction) => {
        const report = await transaction.analysisReport.findUnique({
          where: { id: reportId },
          select: { createdAt: true, expiresAt: true },
        });
        if (!report) return;
        await transaction.reportShareLink.deleteMany({ where: { reportId } });
        const usual = new Date(report.createdAt.getTime() + retentionHours * 60 * 60 * 1000);
        if (usual < report.expiresAt) {
          await transaction.analysisReport.update({
            where: { id: reportId },
            data: { expiresAt: usual },
          });
        }
      });
    },

    // Leaves the report ID out. Whoever knows it can delete the report.
    async read(token) {
      const { report, expiresAt } = await findReport(token, WITH_RESULTS);
      const shared = toPublicReport(report);
      delete shared.id;
      return { ...shared, expiresAt };
    },

    async readScreenshot(token, id) {
      const { report } = await findReport(token, {
        screenshots: { where: { id }, select: { image: true } },
      });
      return report.screenshots[0] ? Buffer.from(report.screenshots[0].image) : null;
    },
  };
}

module.exports = { createShareService };
