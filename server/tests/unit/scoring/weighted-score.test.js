const { INITIAL_WEIGHTS, calculateRisk } = require('../../../src/scoring/weighted-score');
const { moduleResults } = require('../../helpers/module-results');

function risk(scores, weights) {
  const { score, tier } = calculateRisk(moduleResults(scores), weights);
  return { score, tier };
}

describe('calculateRisk', () => {
  it.each([
    ['M1', 15],
    ['M2', 35],
    ['M3', 30],
    ['M4', 20],
  ])('gives %s a weight of %i%', (module, expected) => {
    expect(risk({ [module]: 100 }).score).toBe(expected);
  });

  it('goes from 0 to 100', () => {
    expect(risk({ M1: 0, M2: 0, M3: 0, M4: 0 })).toEqual({ score: 0, tier: 'UNVERIFIED' });
    expect(risk({ M1: 100, M2: 100, M3: 100, M4: 100 })).toEqual({ score: 100, tier: 'HIGH_RISK' });
  });

  // The exact totals are 33.4, 33.5, 66.4 and 66.5.
  it.each([
    [{ M3: 46, M4: 98 }, 33, 'UNVERIFIED'],
    [{ M3: 55, M4: 85 }, 34, 'CAUTION'],
    [{ M2: 48, M3: 100, M4: 98 }, 66, 'CAUTION'],
    [{ M2: 50, M3: 100, M4: 95 }, 67, 'HIGH_RISK'],
  ])('rounds before choosing the tier: %j', (scores, score, tier) => {
    expect(risk(scores)).toEqual({ score, tier });
  });

  it('has no decimal errors at a tier boundary', () => {
    // The exact total is 33.5, but 0.35 * 6 + 0.3 * 92 + 0.2 * 19 gives
    // 33.49999999999999 in JavaScript, which would round to UNVERIFIED.
    expect(risk({ M2: 6, M3: 92, M4: 19 })).toEqual({ score: 34, tier: 'CAUTION' });
  });

  it('shows how many points each module added', () => {
    const { score, contributions } = calculateRisk(moduleResults({ M1: 55, M2: 0, M3: 85 }));

    expect(contributions).toEqual([
      { module: 'M1', weight: 15, moduleScore: 55, points: 8.25 },
      { module: 'M2', weight: 35, moduleScore: 0, points: 0 },
      { module: 'M3', weight: 30, moduleScore: 85, points: 25.5 },
      { module: 'M4', weight: 20, moduleScore: null, points: 0 },
    ]);
    expect(score).toBe(34); // 33.75
  });

  it('does not depend on the order of the results', () => {
    const results = moduleResults({ M1: 10, M2: 50, M3: 85, M4: 40 });

    expect(calculateRisk([...results].reverse())).toEqual(calculateRisk(results));
  });

  describe('known limits of the formula (docs/architecture.md)', () => {
    it('keeps a new phishing site out of HIGH_RISK when M2 finds nothing', () => {
      expect(risk({ M1: 100, M2: 0, M3: 100, M4: 100 })).toEqual({ score: 65, tier: 'CAUTION' });
    });

    it('stops at 45 for a new sender domain without a link', () => {
      expect(risk({ M1: 100, M3: 100 })).toEqual({ score: 45, tier: 'CAUTION' });
    });

    it('keeps a free-mail scam without a link at UNVERIFIED', () => {
      expect(risk({ M1: 100, M3: 50 })).toEqual({ score: 30, tier: 'UNVERIFIED' });
    });

    it('stops at 15 for text alone, because weights are never redistributed', () => {
      expect(risk({ M1: 100 })).toEqual({ score: 15, tier: 'UNVERIFIED' });
    });
  });

  describe('other weights', () => {
    it('can replace the initial ones', () => {
      expect(risk({ M1: 80, M2: 20 }, { M1: 50, M2: 50, M3: 0, M4: 0 }).score).toBe(50);
    });

    it.each([
      { M1: 15, M2: 35, M3: 30, M4: 21 },
      { M1: 0.15, M2: 0.35, M3: 0.3, M4: 0.2 },
      { M1: -10, M2: 50, M3: 30, M4: 30 },
      { M1: 35, M2: 35, M3: 30 },
    ])('are refused if they are not percentages that add up to 100: %j', (weights) => {
      expect(() => risk({}, weights)).toThrow('add up to 100');
    });

    it('cannot be created by changing the initial ones', () => {
      expect(Object.isFrozen(INITIAL_WEIGHTS)).toBe(true);
    });
  });

  it('refuses a missing or repeated module', () => {
    const results = moduleResults();

    expect(() => calculateRisk(results.slice(1))).toThrow('one result from M1, but got 0');
    expect(() => calculateRisk([...results, results[2]])).toThrow('one result from M3, but got 2');
  });
});
