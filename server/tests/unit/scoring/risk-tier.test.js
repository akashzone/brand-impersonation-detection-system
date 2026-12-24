const { TIERS, tierForScore } = require('../../../src/scoring/risk-tier');

describe('tierForScore', () => {
  it.each([
    [0, 'UNVERIFIED'],
    [33, 'UNVERIFIED'],
    [34, 'CAUTION'],
    [66, 'CAUTION'],
    [67, 'HIGH_RISK'],
    [100, 'HIGH_RISK'],
  ])('gives a score of %i the tier %s', (score, tier) => {
    expect(tierForScore(score)).toBe(tier);
  });

  it.each([-1, 101, 33.5, NaN, null, undefined, '50'])('refuses %p', (score) => {
    expect(() => tierForScore(score)).toThrow('whole number from 0 to 100');
  });
});

describe('TIERS', () => {
  it('go from lowest to highest, and never include a safe tier', () => {
    expect(TIERS).toEqual(['UNVERIFIED', 'CAUTION', 'HIGH_RISK']);
  });
});
