const { emptyTargets } = require('../../src/modules/targets');

const CHECKED_AT = '2026-12-24T10:00:00.000Z';

function result(module, points) {
  return {
    module,
    status: 'APPLIED',
    score: points,
    evidence: points ? [{ ruleId: `${module}_TEST_RULE`, points, description: 'A finding.' }] : [],
    explanation: 'Made for a test.',
    observations: {},
    checkedAt: CHECKED_AT,
  };
}

// Modules that answer straight away. Pass replacements for the interesting ones.
function fakeModules(changes = {}) {
  const fake = (id, value = {}) => ({
    id,
    timeoutMs: 100,
    collect: jest.fn().mockResolvedValue(value),
    merge: jest.fn((first) => first),
    score: () => result(id, 0),
    ...changes[id.toLowerCase()],
  });

  return {
    m1: fake('M1', { targets: { ...emptyTargets(), urls: ['https://a.example/'] } }),
    m2: fake('M2'),
    m3: fake('M3'),
    m4: fake('M4', { discovered: {} }),
    m5: fake('M5', { status: 'APPLIED', matches: [] }),
  };
}

module.exports = { fakeModules, result };
