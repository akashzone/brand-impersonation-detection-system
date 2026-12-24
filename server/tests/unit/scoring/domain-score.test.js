const { combineDomainScores } = require('../../../src/scoring/domain-score');

describe('combineDomainScores', () => {
  it.each([
    // [age, spoofing, expected, why]
    [0, 0, 0, 'nothing suspicious'],
    [80, 0, 80, 'only new'],
    [0, 85, 85, 'only spoofing: an old domain does not cancel it out'],
    [25, 60, 60, 'the higher one counts'],
    [55, 60, 70, 'both suspicious, so 10 more'],
    [60, 55, 70, 'the same the other way round'],
    [80, 90, 100, 'exactly 100 with the bonus'],
    [100, 100, 100, 'never above 100'],
    [30, 50, 50, 'unknown age (30) is not suspicious enough for the bonus'],
  ])('combines age %i and spoofing %i into %i: %s', (ageScore, spoofScore, expected) => {
    expect(combineDomainScores({ ageScore, spoofScore })).toBe(expected);
  });

  it.each([
    [50, 50, 60],
    [49, 50, 50],
    [50, 49, 50],
  ])(
    'adds the bonus only from 50 for both: age %i, spoofing %i',
    (ageScore, spoofScore, expected) => {
      expect(combineDomainScores({ ageScore, spoofScore })).toBe(expected);
    },
  );

  it.each([-1, 101, 50.5, NaN, null, undefined, '50'])('refuses %p', (broken) => {
    expect(() => combineDomainScores({ ageScore: broken, spoofScore: 0 })).toThrow('ageScore');
    expect(() => combineDomainScores({ ageScore: 0, spoofScore: broken })).toThrow('spoofScore');
  });
});
