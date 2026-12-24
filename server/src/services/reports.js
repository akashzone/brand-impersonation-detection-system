const { MODULES } = require('../scoring/module-result');
const {
  INCOMPLETE_TEXT,
  MODULE_NAMES,
  explainTier,
  explainModule,
} = require('../scoring/explanations');

const HOUR_MS = 60 * 60 * 1000;

const WITH_RESULTS = {
  modules: { include: { evidence: { orderBy: { position: 'asc' } } } },
  screenshots: { select: { id: true, url: true } },
};

// Turns database rows into the report that the API returns. Raw observations
// stay inside, because they are for the evaluation and not for readers.
function toPublicReport(row) {
  const modules = [...row.modules]
    .sort((a, b) => MODULES.indexOf(a.module) - MODULES.indexOf(b.module))
    .sort((a, b) => b.points - a.points)
    .map((result) => ({
      module: result.module,
      name: MODULE_NAMES[result.module],
      status: result.status,
      score: result.score,
      weight: result.weight,
      points: result.points,
      summary: explainModule(result),
      explanation: result.explanation,
      checkedAt: result.checkedAt,
      evidence: result.evidence.map(({ ruleId, points, description, subject }) => ({
        ruleId,
        points,
        description,
        subject,
      })),
    }));

  return {
    id: row.id,
    score: row.score,
    tier: row.tier,
    tierFromScore: row.tierFromScore,
    summary: explainTier(row.tier, row.score),
    isComplete: row.isComplete,
    completenessNote: row.isComplete ? null : INCOMPLETE_TEXT,
    modules,
    community: row.community,
    screenshots: row.screenshots,
    createdAt: row.createdAt,
    completedAt: row.completedAt,
    expiresAt: row.expiresAt,
  };
}

// Everything that reads or writes reports in the database.
function createReportService({ database, retentionHours = 24, now = () => new Date() }) {
  return {
    async create({ message = null, senderEmail = null, screenshot = null }) {
      const report = await database.analysisReport.create({
        data: {
          expiresAt: new Date(now().getTime() + retentionHours * HOUR_MS),
          input: { create: { message, senderEmail, screenshot } },
        },
      });
      return report.id;
    },

    async remove(id) {
      await database.analysisReport.deleteMany({ where: { id } });
    },

    // Returns null if the report doesn't exist or has expired.
    async getStatus(id) {
      return database.analysisReport.findFirst({
        where: { id, expiresAt: { gt: now() } },
        select: { id: true, status: true, stage: true, createdAt: true, completedAt: true },
      });
    },

    async getReport(id) {
      const row = await database.analysisReport.findFirst({
        where: { id, status: 'COMPLETED', expiresAt: { gt: now() } },
        include: WITH_RESULTS,
      });
      return row && toPublicReport(row);
    },

    async getScreenshot(reportId, id) {
      const row = await database.pageScreenshot.findFirst({
        where: { id, reportId, report: { expiresAt: { gt: now() } } },
        select: { image: true },
      });
      return row && Buffer.from(row.image);
    },

    // Returns the submitted message, or null if there is nothing left to do.
    async start(id) {
      const { count } = await database.analysisReport.updateMany({
        where: { id, status: { in: ['QUEUED', 'PROCESSING'] } },
        data: { status: 'PROCESSING' },
      });
      if (count === 0) return null;
      return database.temporaryInput.findUnique({ where: { reportId: id } });
    },

    async setStage(id, stage) {
      await database.analysisReport.updateMany({ where: { id }, data: { stage } });
    },

    // Saves the results and deletes the message, both or neither.
    async complete(id, { assessment, results, durations, screenshots = [] }) {
      const byModule = Object.fromEntries(results.map((result) => [result.module, result]));

      await database.$transaction([
        database.moduleResult.deleteMany({ where: { reportId: id } }),
        database.pageScreenshot.deleteMany({ where: { reportId: id } }),
        database.analysisReport.update({
          where: { id },
          data: {
            status: 'COMPLETED',
            stage: null,
            score: assessment.score,
            tier: assessment.tier,
            tierFromScore: assessment.tierFromScore,
            isComplete: assessment.isComplete,
            community: assessment.community,
            completedAt: now(),
            screenshots: { create: screenshots },
            modules: {
              create: assessment.modules.map((item) => ({
                module: item.module,
                status: item.status,
                score: item.score,
                weight: item.weight,
                points: item.points,
                explanation: item.explanation,
                observations: byModule[item.module].observations,
                checkedAt: item.checkedAt,
                durationMs: durations[item.module],
                evidence: {
                  create: item.evidence.map((evidence, position) => ({ ...evidence, position })),
                },
              })),
            },
          },
        }),
        database.temporaryInput.deleteMany({ where: { reportId: id } }),
      ]);
    },

    // The analysis can't be finished. The message is deleted all the same.
    async fail(id) {
      await database.$transaction([
        database.analysisReport.updateMany({
          where: { id, status: { not: 'COMPLETED' } },
          data: { status: 'FAILED', stage: null, completedAt: now() },
        }),
        database.temporaryInput.deleteMany({ where: { reportId: id } }),
      ]);
    },
  };
}

module.exports = { WITH_RESULTS, createReportService, toPublicReport };
