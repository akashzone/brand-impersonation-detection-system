const { scoreText } = require('../src/modules/m1-extraction');
const { scoreReputation } = require('../src/modules/m2-reputation');
const { scoreDomains } = require('../src/modules/m3-domains');
const { scoreSandbox } = require('../src/modules/m4-sandbox');

const SCORERS = { M1: scoreText, M2: scoreReputation, M3: scoreDomains, M4: scoreSandbox };
const LISTED = ['M2_SAFE_BROWSING_LISTED', 'M2_VIRUSTOTAL_FLAGGED'];
const YOUNG = ['M3_AGE_UNDER_7_DAYS', 'M3_AGE_7_TO_29_DAYS', 'M3_AGE_30_TO_89_DAYS'];

// Calculates a module's result again from what it saw, without any request.
function rescore(module, saved) {
  // Failed modules and those with nothing to check saved no observations.
  if (!saved.observations.checkedAt) return { ...saved, evidence: [] };
  return SCORERS[module](saved.observations);
}

// Turns one saved snapshot into the numbers that the Python evaluation needs.
// Neither text nor links leave this function.
function toScores(snapshot) {
  const results = Object.fromEntries(
    Object.entries(snapshot.modules).map(([module, saved]) => [module, rescore(module, saved)]),
  );
  const evidence = Object.values(results).flatMap((result) => result.evidence);
  const has = (...ruleIds) => evidence.some(({ ruleId }) => ruleIds.includes(ruleId));
  const reputation = evidence.filter(({ ruleId }) => LISTED.includes(ruleId));
  const links = snapshot.modules.M2.observations.links ?? [];

  return {
    id: snapshot.id,
    label: snapshot.label,
    origin: snapshot.origin,
    campaign: snapshot.campaign ?? snapshot.id,
    scores: Object.fromEntries(
      Object.entries(results).map(([module, { score }]) => [module, score]),
    ),
    statuses: Object.fromEntries(
      Object.entries(results).map(([module, { status }]) => [module, status]),
    ),
    communityStatus: snapshot.community.status,
    communityReports: snapshot.community.reports,
    hasLink: links.length > 0,
    // Baseline B2: only what the two reputation services said.
    reputationScore: Math.max(0, ...reputation.map(({ points }) => points)),
    isReputationComplete: !has('M2_SAFE_BROWSING_NOT_CHECKED', 'M2_VIRUSTOTAL_NOT_CHECKED'),
    // Baseline B3: the four conditions that the proposal gives as examples.
    conditions: {
      reputationHit: reputation.length > 0,
      youngDomain: has(...YOUNG),
      credentialForm: has('M4_LOGIN_FORM'),
      paymentRequest: has('M1_PAYMENT_REQUEST'),
    },
    // Baseline B1. Null when it was not measured.
    textOnlyScore: snapshot.textOnlyScore,
    durations: snapshot.durations,
    totalMs: snapshot.totalMs,
    requests: snapshot.requests,
  };
}

// Modules whose score changed since the snapshot, because a rule was changed.
const changedModules = (snapshot) =>
  Object.entries(snapshot.modules)
    .filter(([module, saved]) => rescore(module, saved).score !== saved.score)
    .map(([module]) => module);

module.exports = { changedModules, toScores };
