const { MODULES } = require('./module-result');
const { tierForScore } = require('./risk-tier');

// The proposal's initial weights, in percent. Whole percentages keep the
// calculation exact: JavaScript can't store decimals such as 0.35 exactly.
const INITIAL_WEIGHTS = Object.freeze({ M1: 15, M2: 35, M3: 30, M4: 20 });

function assertValidWeights(weights) {
  const values = MODULES.map((module) => weights[module]);
  const areValid = values.every((value) => Number.isInteger(value) && value >= 0);
  const total = values.reduce((sum, value) => sum + value, 0);

  if (!areValid || total !== 100) {
    throw new Error('Weights must be whole percentages for M1 to M4 that add up to 100');
  }
}

function findResult(results, module) {
  const matches = results.filter((result) => result.module === module);
  if (matches.length !== 1) {
    throw new Error(`Expected one result from ${module}, but got ${matches.length}`);
  }
  return matches[0];
}

// Combines the results of M1 to M4 into one risk score and its tier. Expects
// results that have passed parseModuleResult. Every module must have a result,
// so one that didn't run can't be forgotten: it says so in its status.
function calculateRisk(results, weights = INITIAL_WEIGHTS) {
  assertValidWeights(weights);

  const contributions = MODULES.map((module) => {
    const { score: moduleScore } = findResult(results, module);
    const weight = weights[module];
    // A module without a score adds nothing. The other weights stay the same,
    // as the proposal requires.
    return { module, weight, moduleScore, points: (weight * (moduleScore ?? 0)) / 100 };
  });

  // Add up in hundredths of a point, which are always whole numbers. Adding 50
  // and dropping the rest rounds half up: 33.49 becomes 33, and 33.5 becomes 34.
  const hundredths = contributions.reduce(
    (sum, { weight, moduleScore }) => sum + weight * (moduleScore ?? 0),
    0,
  );
  const score = Math.floor((hundredths + 50) / 100);

  return { score, tier: tierForScore(score), contributions };
}

module.exports = { INITIAL_WEIGHTS, calculateRisk };
