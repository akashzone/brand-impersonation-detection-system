const { entitiesIn } = require('./entities');

// Looks for published community records. Reports that no moderator has
// published are never read here, so they can't influence anything.
function createCommunityModule({ database }) {
  async function collect(targets) {
    const entities = entitiesIn(targets);
    if (entities.length === 0) return { status: 'NOT_APPLICABLE' };

    const found = await database.communityEntity.findMany({
      where: { OR: entities, reports: { some: { status: 'PUBLISHED' } } },
      select: {
        value: true,
        reports: { where: { status: 'PUBLISHED' }, select: { isIndependent: true } },
      },
    });
    return {
      status: 'APPLIED',
      matches: found.map(({ value, reports }) => ({
        entity: value,
        // Reports that may come from the same person count as one together.
        independentReports: Math.max(1, reports.filter((report) => report.isIndependent).length),
      })),
    };
  }

  function merge(first, second) {
    if (second.status === 'NOT_APPLICABLE') return first;
    if (first.status === 'NOT_APPLICABLE') return second;
    const known = new Set(first.matches.map(({ entity }) => entity));
    return {
      status: 'APPLIED',
      matches: [...first.matches, ...second.matches.filter(({ entity }) => !known.has(entity))],
    };
  }

  return { id: 'M5', timeoutMs: 10_000, collect, merge };
}

module.exports = { createCommunityModule };
