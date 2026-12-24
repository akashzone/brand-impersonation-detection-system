// The Python evaluation checks the same file, which proves that both give the
// same results (ADR-007).
const cases = require('../../../../shared/scoring-cases.json');
const { applyCommunityEscalation } = require('../../../src/scoring/community-escalation');
const { calculateRisk } = require('../../../src/scoring/weighted-score');

it('gives the expected score and tiers in every shared case', () => {
  const actual = cases.map(({ scores, weights, reports }) => {
    const results = Object.entries(scores).map(([module, score]) => ({ module, score }));
    const { score, tier } = calculateRisk(results, weights);
    const community = {
      status: 'APPLIED',
      matches: reports > 0 ? [{ entity: 'x', independentReports: reports }] : [],
    };
    const finalTier = applyCommunityEscalation(tier, community).tier;
    return { scores, weights, reports, score, tier, finalTier };
  });

  expect(cases.length).toBeGreaterThan(100);
  expect(actual).toEqual(cases);
});
