const { MODULES, parseModuleResult } = require('../../src/scoring/module-result');

const CHECKED_AT = '2026-12-24T10:00:00.000Z';

// A correct result with the given score. null means there was nothing to check.
function moduleResult(module, score) {
  const evidence = [{ ruleId: `${module}_TEST_RULE`, points: score, description: 'A finding.' }];

  return parseModuleResult({
    module,
    status: score === null ? 'NOT_APPLICABLE' : 'APPLIED',
    score,
    evidence: score ? evidence : [],
    explanation: 'Made for a test.',
    observations: {},
    checkedAt: score === null ? null : CHECKED_AT,
  });
}

// Results for all four modules, e.g. moduleResults({ M2: 100 }). The modules
// that are left out had nothing to check.
function moduleResults(scores = {}) {
  return MODULES.map((module) => moduleResult(module, scores[module] ?? null));
}

// Like moduleResults(), but with one module that couldn't finish its check.
function resultsWithProblem(module, status) {
  const isInconclusive = status === 'INCONCLUSIVE';
  const problem = parseModuleResult({
    module,
    status,
    score: isInconclusive ? 0 : null,
    evidence: isInconclusive
      ? [{ ruleId: `${module}_TEST_RULE`, points: 0, description: 'Only partly checked.' }]
      : [],
    explanation: 'Made for a test.',
    observations: {},
    checkedAt: CHECKED_AT,
  });

  return moduleResults().map((result) => (result.module === module ? problem : result));
}

module.exports = { moduleResults, resultsWithProblem };
