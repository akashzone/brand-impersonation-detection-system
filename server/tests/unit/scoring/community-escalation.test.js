const {
  applyCommunityEscalation,
  parseCommunityResult,
} = require('../../../src/scoring/community-escalation');

// A lookup that found one entity for each given number of reports.
function lookup(...reportCounts) {
  return parseCommunityResult({
    status: 'APPLIED',
    matches: reportCounts.map((independentReports, index) => ({
      entity: `sender-${index}.example`,
      independentReports,
    })),
  });
}

describe('applyCommunityEscalation', () => {
  it.each([
    // [reports, tier before, tier after, outcome]
    [1, 'UNVERIFIED', 'CAUTION', 'REPORTED'],
    [1, 'CAUTION', 'HIGH_RISK', 'REPORTED'],
    [1, 'HIGH_RISK', 'HIGH_RISK', 'REPORTED'],
    [2, 'UNVERIFIED', 'CAUTION', 'REPORTED'],
    [3, 'UNVERIFIED', 'HIGH_RISK', 'MANY_REPORTS'],
    [3, 'CAUTION', 'HIGH_RISK', 'MANY_REPORTS'],
    [3, 'HIGH_RISK', 'HIGH_RISK', 'MANY_REPORTS'],
    [50, 'UNVERIFIED', 'HIGH_RISK', 'MANY_REPORTS'],
  ])('with %i report(s), %s becomes %s', (reports, before, after, outcome) => {
    expect(applyCommunityEscalation(before, lookup(reports))).toEqual({
      tier: after,
      tierFromScore: before,
      outcome,
      reports,
    });
  });

  describe.each(['UNVERIFIED', 'CAUTION', 'HIGH_RISK'])('leaves %s unchanged', (tier) => {
    it.each([
      ['there is no record', { status: 'APPLIED', matches: [] }, 'NO_RECORD'],
      ['there was nothing to look up', { status: 'NOT_APPLICABLE' }, 'NOTHING_TO_LOOK_UP'],
      ['the database was unavailable', { status: 'UNAVAILABLE' }, 'NOT_CHECKED'],
      ['the lookup failed', { status: 'FAILED' }, 'NOT_CHECKED'],
    ])('when %s', (_name, community, outcome) => {
      expect(applyCommunityEscalation(tier, parseCommunityResult(community))).toEqual({
        tier,
        tierFromScore: tier,
        outcome,
        reports: 0,
      });
    });
  });

  it('does not add up reports about different entities', () => {
    const result = applyCommunityEscalation('UNVERIFIED', lookup(1, 1, 1));

    expect(result).toMatchObject({ tier: 'CAUTION', outcome: 'REPORTED', reports: 1 });
  });

  it('uses the most-reported entity', () => {
    const result = applyCommunityEscalation('UNVERIFIED', lookup(1, 4, 2));

    expect(result).toMatchObject({ tier: 'HIGH_RISK', reports: 4 });
  });

  it('refuses an unknown tier', () => {
    expect(() => applyCommunityEscalation('SAFE', lookup(1))).toThrow('Unknown risk tier');
  });
});

describe('parseCommunityResult', () => {
  it.each([
    ['a score', { status: 'APPLIED', matches: [], score: 0 }],
    ['matches from a failed lookup', { status: 'UNAVAILABLE', matches: [] }],
    ['a successful lookup without a list', { status: 'APPLIED' }],
    ['an unknown status', { status: 'CLEAN' }],
    ['nothing', null],
  ])('refuses %s', (_name, value) => {
    expect(() => parseCommunityResult(value)).toThrow('Invalid community result');
  });

  it.each([0, -1, 1.5, '3', null])('refuses %p as a number of reports', (independentReports) => {
    const value = { status: 'APPLIED', matches: [{ entity: 'a.example', independentReports }] };

    expect(() => parseCommunityResult(value)).toThrow('matches.0.independentReports');
  });

  it('does not repeat rejected values, which can contain personal data', () => {
    const value = {
      status: 'APPLIED',
      matches: [{ entity: 'private@mail.example', independentReports: 0 }],
    };

    expect(() => parseCommunityResult(value)).not.toThrow(/private/);
  });
});
