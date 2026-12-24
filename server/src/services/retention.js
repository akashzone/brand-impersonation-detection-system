const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// Deletes everything that has reached the end of its time.
function createRetentionService({ database, reports, auditDays, now = () => new Date() }) {
  return async function cleanUp() {
    const time = now();

    // An analysis takes minutes. After an hour, something went wrong, and the
    // message must not stay behind.
    const stuck = await database.temporaryInput.findMany({
      where: { createdAt: { lt: new Date(time.getTime() - HOUR_MS) } },
      select: { reportId: true },
    });
    for (const { reportId } of stuck) await reports.fail(reportId);

    const [expiredReports, links, sessions, auditLogs] = await Promise.all([
      database.analysisReport.deleteMany({ where: { expiresAt: { lte: time } } }),
      database.reportShareLink.deleteMany({ where: { expiresAt: { lte: time } } }),
      database.moderatorSession.deleteMany({ where: { expiresAt: { lte: time } } }),
      database.auditLog.deleteMany({
        where: { createdAt: { lt: new Date(time.getTime() - auditDays * DAY_MS) } },
      }),
    ]);
    return {
      stuck: stuck.length,
      reports: expiredReports.count,
      links: links.count,
      sessions: sessions.count,
      auditLogs: auditLogs.count,
    };
  };
}

module.exports = { createRetentionService };
