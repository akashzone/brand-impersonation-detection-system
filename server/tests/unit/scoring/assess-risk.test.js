const explanations = require('../../../src/scoring/explanations');
const { assessRisk } = require('../../../src/scoring/assess-risk');
const { moduleResults, resultsWithProblem } = require('../../helpers/module-results');

const NO_RECORD = { status: 'APPLIED', matches: [] };
const ONE_REPORT = {
  status: 'APPLIED',
  matches: [{ entity: 'evil.example', independentReports: 1 }],
};

describe('assessRisk', () => {
  it('puts the module that added the most points first', () => {
    const report = assessRisk({
      results: moduleResults({ M1: 55, M2: 0, M3: 85 }),
      community: NO_RECORD,
    });

    expect(report).toMatchObject({ score: 34, tier: 'CAUTION', isComplete: true });
    expect(report.modules.map(({ module }) => module)).toEqual(['M3', 'M1', 'M2', 'M4']);
    expect(report.modules[0].summary).toBe('Domain analysis added 25.5 points to the score.');
  });

  it('keeps the tier from the score when reports raise it', () => {
    const report = assessRisk({ results: moduleResults({ M1: 100 }), community: ONE_REPORT });

    expect(report).toMatchObject({ score: 15, tierFromScore: 'UNVERIFIED', tier: 'CAUTION' });
    expect(report.community.explanation).toContain('raised the risk level');
  });

  it('says when a check is missing', () => {
    const report = assessRisk({
      results: resultsWithProblem('M2', 'UNAVAILABLE'),
      community: NO_RECORD,
    });

    expect(report.isComplete).toBe(false);
    expect(report.completenessNote).toContain('Incomplete analysis');
    expect(report.modules.find(({ module }) => module === 'M2').summary).toContain(
      'could not be done',
    );
  });

  it('refuses a faulty module result', () => {
    const results = moduleResults().map((result) => ({ ...result, score: 0 }));

    expect(() => assessRisk({ results, community: NO_RECORD })).toThrow('Invalid module result');
  });
});

describe('fixed sentences', () => {
  it('never call an offer safe, genuine or trusted', () => {
    const outcomes = ['NOTHING_TO_LOOK_UP', 'NOT_CHECKED', 'NO_RECORD', 'REPORTED', 'MANY_REPORTS'];
    const sentences = [
      ...Object.values(explanations.TIER_TEXT),
      explanations.LOW_SCORE_TEXT,
      ...Object.values(explanations.STATUS_TEXT),
      ...outcomes.map((outcome) => explanations.explainCommunity({ outcome, reports: 3 })),
    ].join(' ');

    expect(sentences).not.toMatch(/\b(safe|legitimate|trusted|trustworthy|clean)\b/i);
    expect(sentences.match(/genuine/g)).toHaveLength(1); // "not evidence that ... genuine"
  });

  it('says that nothing was found only when nothing was found', () => {
    const { explainTier } = explanations;

    expect(explainTier('UNVERIFIED', 0)).toContain('No indicators found');
    expect(explainTier('UNVERIFIED', 1)).toContain('Some warning signs');
    expect(explainTier('CAUTION', 34)).toBe(explanations.TIER_TEXT.CAUTION);
  });
});
