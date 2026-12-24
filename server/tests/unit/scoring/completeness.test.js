const { assessCompleteness } = require('../../../src/scoring/completeness');
const { calculateRisk } = require('../../../src/scoring/weighted-score');
const { moduleResults, resultsWithProblem } = require('../../helpers/module-results');

const NO_RECORD = { status: 'APPLIED', matches: [] };
const COMPLETE = { isComplete: true, incompleteChecks: [] };

describe('assessCompleteness', () => {
  it('is complete when every module ran, even if they found nothing', () => {
    const results = moduleResults({ M1: 0, M2: 0, M3: 0, M4: 0 });

    expect(assessCompleteness(results, NO_RECORD)).toEqual(COMPLETE);
  });

  it('is complete when there was nothing to check', () => {
    expect(assessCompleteness(moduleResults(), { status: 'NOT_APPLICABLE' })).toEqual(COMPLETE);
  });

  describe.each(['INCONCLUSIVE', 'UNAVAILABLE', 'FAILED'])('is incomplete for %s', (status) => {
    it.each(['M1', 'M2', 'M3', 'M4'])('from %s', (module) => {
      expect(assessCompleteness(resultsWithProblem(module, status), NO_RECORD)).toEqual({
        isComplete: false,
        incompleteChecks: [{ module, status }],
      });
    });
  });

  it.each(['UNAVAILABLE', 'FAILED'])('is incomplete when the community lookup is %s', (status) => {
    expect(assessCompleteness(moduleResults(), { status })).toEqual({
      isComplete: false,
      incompleteChecks: [{ module: 'M5', status }],
    });
  });

  it('lists every missing check', () => {
    const results = resultsWithProblem('M2', 'UNAVAILABLE');

    expect(assessCompleteness(results, { status: 'FAILED' }).incompleteChecks).toEqual([
      { module: 'M2', status: 'UNAVAILABLE' },
      { module: 'M5', status: 'FAILED' },
    ]);
  });

  it('counts a status it does not know as incomplete', () => {
    expect(assessCompleteness(moduleResults(), { status: 'NEW' }).isComplete).toBe(false);
  });

  it('refuses a missing module instead of ignoring it', () => {
    expect(() => assessCompleteness(moduleResults().slice(1), NO_RECORD)).toThrow(
      'one result from M1, but got 0',
    );
  });

  it('tells apart two messages with the same score', () => {
    const checked = moduleResults({ M2: 0 });
    const notChecked = resultsWithProblem('M2', 'UNAVAILABLE');

    expect(calculateRisk(checked).score).toBe(calculateRisk(notChecked).score);
    expect(assessCompleteness(checked, NO_RECORD).isComplete).toBe(true);
    expect(assessCompleteness(notChecked, NO_RECORD).isComplete).toBe(false);
  });
});
