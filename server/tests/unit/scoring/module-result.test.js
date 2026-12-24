const { parseModuleResult } = require('../../../src/scoring/module-result');

const CHECKED_AT = '2026-12-24T10:00:00.000Z';

const LISTED = {
  ruleId: 'M2_SAFE_BROWSING_LISTED',
  points: 100,
  description: 'Google Safe Browsing lists this link as dangerous.',
  subject: 'https://evil.example/login',
};
const NOT_CHECKED = {
  ruleId: 'M2_VIRUSTOTAL_NOT_CHECKED',
  points: 0,
  description: 'VirusTotal could not be reached.',
};

// A correct result. Each test changes only the part it is about.
function result(changes = {}) {
  return {
    module: 'M2',
    status: 'APPLIED',
    score: 100,
    evidence: [LISTED],
    explanation: 'One link is on a list of dangerous sites.',
    observations: { links: [{ safeBrowsing: 'LISTED' }] },
    checkedAt: CHECKED_AT,
    ...changes,
  };
}

function withoutScore(status, changes = {}) {
  return result({ status, score: null, evidence: [], ...changes });
}

function withEvidence(changes) {
  return result({ evidence: [{ ...LISTED, ...changes }] });
}

describe('parseModuleResult', () => {
  it.each([
    ['APPLIED', result()],
    ['APPLIED, nothing found', result({ score: 0, evidence: [] })],
    [
      'INCONCLUSIVE, with points',
      result({ status: 'INCONCLUSIVE', evidence: [LISTED, NOT_CHECKED] }),
    ],
    [
      'INCONCLUSIVE, no points',
      result({ status: 'INCONCLUSIVE', score: 0, evidence: [NOT_CHECKED] }),
    ],
    ['NOT_APPLICABLE', withoutScore('NOT_APPLICABLE', { checkedAt: null })],
    ['UNAVAILABLE', withoutScore('UNAVAILABLE', { evidence: [NOT_CHECKED] })],
    ['FAILED', withoutScore('FAILED')],
  ])('accepts a correct result: %s', (_name, value) => {
    expect(parseModuleResult(value)).toEqual(value);
  });

  describe('score', () => {
    it.each([-1, 101, 50.5, NaN, Infinity, '50', null, undefined])('rejects %p', (score) => {
      expect(() => parseModuleResult(result({ score }))).toThrow('score');
    });

    it.each([1, 100])('accepts %p', (score) => {
      expect(parseModuleResult(result({ score })).score).toBe(score);
    });

    it.each(['NOT_APPLICABLE', 'UNAVAILABLE', 'FAILED'])(
      'cannot be 0 when the status is %s, because that would look clean',
      (status) => {
        const checkedAt = status === 'NOT_APPLICABLE' ? null : CHECKED_AT;

        expect(() => parseModuleResult(withoutScore(status, { score: 0, checkedAt }))).toThrow(
          'score',
        );
      },
    );
  });

  describe('evidence', () => {
    it('must explain a score above 0', () => {
      const unexplained = result({ evidence: [NOT_CHECKED] });

      expect(() => parseModuleResult(unexplained)).toThrow('must explain a score above 0');
    });

    it('cannot have points that the score leaves out', () => {
      expect(() => parseModuleResult(result({ score: 0 }))).toThrow('must be above 0');
      expect(() => parseModuleResult(withoutScore('UNAVAILABLE', { evidence: [LISTED] }))).toThrow(
        'must be above 0',
      );
    });

    it('must say why a result is inconclusive', () => {
      const unexplained = result({ status: 'INCONCLUSIVE', score: 0, evidence: [] });

      expect(() => parseModuleResult(unexplained)).toThrow('must say why');
    });

    it('must come from a rule of the same module', () => {
      expect(() => parseModuleResult(result({ module: 'M3' }))).toThrow('must belong to M3');
    });

    it.each([
      ['ruleId', 'safe browsing'],
      ['points', 101],
      ['description', '  '],
      ['subject', 'a'.repeat(2049)],
    ])('rejects a wrong %s', (field, value) => {
      expect(() => parseModuleResult(withEvidence({ [field]: value }))).toThrow(
        `evidence.0.${field}`,
      );
    });
  });

  it.each([
    ['module', 'M5'],
    ['status', 'SAFE'],
    ['explanation', ''],
    ['observations', undefined],
    ['observations', { lookup: () => {} }],
    ['checkedAt', 'yesterday'],
    ['checkedAt', null],
  ])('rejects a wrong %s: %p', (field, value) => {
    expect(() => parseModuleResult(result({ [field]: value }))).toThrow(field);
  });

  it('rejects a field it does not know, such as a misspelled name', () => {
    expect(() => parseModuleResult(result({ scroe: 100 }))).toThrow('scroe');
  });

  it.each([null, undefined, 'M2', []])('rejects %p instead of a result', (value) => {
    expect(() => parseModuleResult(value)).toThrow('Invalid module result');
  });

  it('does not repeat rejected values, which can contain message content', () => {
    const faulty = result({
      score: 'private-one',
      status: 'APPLIED',
      explanation: 7,
      evidence: [{ ...LISTED, ruleId: 'private-two', subject: 'private-three'.repeat(1000) }],
    });

    expect(() => parseModuleResult(faulty)).toThrow('Invalid module result');
    expect(() => parseModuleResult(faulty)).not.toThrow(/private/);
  });
});
