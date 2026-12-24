const { z } = require('zod');
const { TIERS } = require('./risk-tier');

// The proposal's starting value, which the evaluation may change.
const HIGH_RISK_REPORT_COUNT = 3;

// One sender, domain, link, brand or handle that has published reports.
const matchSchema = z.strictObject({
  entity: z.string().min(1).max(2048),
  // Only reports that a moderator published and confirmed as independent.
  independentReports: z.int().min(1),
});

// What the community lookup (M5) must return. It has no score, because M5 isn't
// part of the weighted formula.
const communityResultSchema = z.discriminatedUnion('status', [
  // The lookup worked. An empty list means that there is no record.
  z.strictObject({ status: z.literal('APPLIED'), matches: z.array(matchSchema) }),
  // There was nothing to look up.
  z.strictObject({ status: z.literal('NOT_APPLICABLE') }),
  // The lookup couldn't be done. This is not the same as finding no record.
  z.strictObject({ status: z.literal('UNAVAILABLE') }),
  z.strictObject({ status: z.literal('FAILED') }),
]);

// Checks the result of a community lookup and returns it, or throws.
function parseCommunityResult(value) {
  const parsed = communityResultSchema.safeParse(value);

  if (!parsed.success) {
    // Name the fields but not their values, which can contain personal data.
    const problems = parsed.error.issues.map(
      (issue) => `  - ${issue.path.join('.') || 'result'}: ${issue.message}`,
    );
    throw new Error(`Invalid community result:\n${problems.join('\n')}`);
  }

  return parsed.data;
}

function raiseOneLevel(tier) {
  const highest = TIERS.length - 1;
  return TIERS[Math.min(TIERS.indexOf(tier) + 1, highest)];
}

// Raises the tier if other creators have reported someone in this message.
// Expects a result that has passed parseCommunityResult. The tier can only go
// up, and the score isn't involved at all.
//
// "outcome" says what happened, so that the report can explain it.
function applyCommunityEscalation(tierFromScore, community) {
  if (!TIERS.includes(tierFromScore)) {
    throw new Error('Unknown risk tier');
  }

  const unchanged = (outcome) => ({ tier: tierFromScore, tierFromScore, outcome, reports: 0 });

  if (community.status === 'NOT_APPLICABLE') return unchanged('NOTHING_TO_LOOK_UP');
  if (community.status !== 'APPLIED') return unchanged('NOT_CHECKED');
  if (community.matches.length === 0) return unchanged('NO_RECORD');

  // Use the most-reported entity and don't add entities together. One report
  // often names both an email address and its domain, and would count twice.
  const reports = Math.max(...community.matches.map((match) => match.independentReports));

  if (reports >= HIGH_RISK_REPORT_COUNT) {
    return { tier: 'HIGH_RISK', tierFromScore, outcome: 'MANY_REPORTS', reports };
  }
  return { tier: raiseOneLevel(tierFromScore), tierFromScore, outcome: 'REPORTED', reports };
}

module.exports = { applyCommunityEscalation, parseCommunityResult };
