const { applyCommunityEscalation, parseCommunityResult } = require('./community-escalation');
const { assessCompleteness } = require('./completeness');
const {
  INCOMPLETE_TEXT,
  MODULE_NAMES,
  explainTier,
  explainCommunity,
  explainModule,
} = require('./explanations');
const { findResult, parseModuleResult } = require('./module-result');
const { calculateRisk } = require('./weighted-score');

// The single entry point of the scoring engine. Takes the results of M1 to M4
// and of the community lookup, and returns everything a report needs.
function assessRisk({ results, community, weights }) {
  const checkedResults = results.map(parseModuleResult);
  const checkedCommunity = parseCommunityResult(community);

  const risk = calculateRisk(checkedResults, weights);
  const escalation = applyCommunityEscalation(risk.tier, checkedCommunity);
  const { isComplete, incompleteChecks } = assessCompleteness(checkedResults, checkedCommunity);

  const modules = risk.contributions
    .map(({ module, weight, moduleScore, points }) => {
      const { status, evidence, explanation, checkedAt } = findResult(checkedResults, module);
      return {
        module,
        name: MODULE_NAMES[module],
        status,
        score: moduleScore,
        weight,
        points,
        summary: explainModule({ module, status, points }),
        explanation,
        // The findings that matter most come first.
        evidence: [...evidence].sort((a, b) => b.points - a.points),
        checkedAt,
      };
    })
    // The module that added the most points comes first. Equal ones keep their
    // order, because sort() is stable.
    .sort((a, b) => b.points - a.points);

  return {
    score: risk.score,
    tier: escalation.tier,
    tierFromScore: risk.tier,
    summary: explainTier(escalation.tier, risk.score),
    isComplete,
    incompleteChecks,
    completenessNote: isComplete ? null : INCOMPLETE_TEXT,
    modules,
    community: {
      status: checkedCommunity.status,
      outcome: escalation.outcome,
      reports: escalation.reports,
      explanation: explainCommunity(escalation),
    },
  };
}

module.exports = { assessRisk };
