const { AppError } = require('../lib/errors');

const PAGE_SIZE = 25;

// Which decision is possible from which status, and where it leads.
const DECISIONS = {
  START_REVIEW: { from: ['SUBMITTED'], to: 'UNDER_REVIEW' },
  PUBLISH: { from: ['UNDER_REVIEW'], to: 'PUBLISHED' },
  REJECT: { from: ['SUBMITTED', 'UNDER_REVIEW'], to: 'REJECTED' },
  TAKE_DOWN: { from: ['PUBLISHED'], to: 'REJECTED' },
  REOPEN: { from: ['REJECTED'], to: 'UNDER_REVIEW' },
};

const REPORT_FIELDS = {
  id: true,
  category: true,
  status: true,
  createdAt: true,
  publishedAt: true,
  isIndependent: true,
  entity: { select: { type: true, value: true } },
};

// What signed-in moderators can do.
function createModerationService({ database, now = () => new Date() }) {
  const notFound = () => new AppError(404, 'REPORT_NOT_FOUND', 'This report does not exist.');

  async function getReport(id) {
    const report = await database.communityReport.findUnique({
      where: { id },
      select: {
        ...REPORT_FIELDS,
        entityId: true,
        description: true,
        evidence: true,
        publicSummary: true,
        reviews: {
          orderBy: { createdAt: 'asc' },
          select: {
            decision: true,
            note: true,
            createdAt: true,
            moderator: { select: { username: true } },
          },
        },
      },
    });
    if (!report) throw notFound();

    const { entityId, reviews, ...rest } = report;
    // Helps to judge whether reports are independent of each other.
    const others = await database.communityReport.findMany({
      where: { entityId, id: { not: id } },
      select: { id: true, status: true, createdAt: true, description: true, isIndependent: true },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });
    return {
      ...rest,
      reviews: reviews.map(({ moderator, ...review }) => ({
        ...review,
        moderator: moderator.username,
      })),
      otherReports: others,
    };
  }

  return {
    getReport,

    async listReports({ status, page }) {
      const where = { status };
      const [total, reports] = await Promise.all([
        database.communityReport.count({ where }),
        database.communityReport.findMany({
          where,
          select: REPORT_FIELDS,
          orderBy: { createdAt: 'asc' },
          skip: (page - 1) * PAGE_SIZE,
          take: PAGE_SIZE,
        }),
      ]);
      return { reports, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), total };
    },

    // Changes the status and writes the log, both or neither.
    async decide(id, { decision, note, publicSummary, isIndependent = false }, moderatorId) {
      const { from, to } = DECISIONS[decision];
      await database.$transaction(async (transaction) => {
        // The status is part of the condition, so two moderators who decide at
        // the same moment can't both succeed.
        const { count } = await transaction.communityReport.updateMany({
          where: { id, status: { in: from } },
          data: {
            status: to,
            ...(decision === 'PUBLISH' && { publicSummary, isIndependent, publishedAt: now() }),
            ...(decision === 'TAKE_DOWN' && { publishedAt: null, isIndependent: false }),
          },
        });
        if (count === 0) {
          const exists = await transaction.communityReport.count({ where: { id } });
          if (!exists) throw notFound();
          throw new AppError(
            409,
            'DECISION_NOT_POSSIBLE',
            'This decision is not possible in the current status of the report.',
          );
        }
        await transaction.moderationReview.create({
          data: { reportId: id, moderatorId, decision, note },
        });
        await transaction.auditLog.create({
          data: {
            action: `REPORT_${decision}`,
            targetType: 'COMMUNITY_REPORT',
            targetId: id,
            actor: moderatorId,
          },
        });
      });
      return getReport(id);
    },

    async listCorrections() {
      return database.correctionRequest.findMany({
        where: { resolvedAt: null },
        select: {
          id: true,
          explanation: true,
          contact: true,
          createdAt: true,
          entity: {
            select: {
              type: true,
              value: true,
              reports: { where: { status: 'PUBLISHED' }, select: { id: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
        take: 100,
      });
    },

    async resolveCorrection(id, resolution, moderatorId) {
      const { count } = await database.correctionRequest.updateMany({
        where: { id, resolvedAt: null },
        // The contact is not needed any more.
        data: { resolvedAt: now(), resolvedById: moderatorId, resolution, contact: null },
      });
      if (count === 0) {
        throw new AppError(404, 'CORRECTION_NOT_FOUND', 'This request does not exist or is done.');
      }
      await database.auditLog.create({
        data: {
          action: 'CORRECTION_RESOLVED',
          targetType: 'CORRECTION_REQUEST',
          targetId: id,
          actor: moderatorId,
        },
      });
    },
  };
}

module.exports = { DECISIONS, createModerationService };
