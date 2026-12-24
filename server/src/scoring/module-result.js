const { z } = require('zod');

// The four modules that count towards the score. M5, the community database,
// is not here: it can raise the tier afterwards but has no score of its own.
const MODULES = ['M1', 'M2', 'M3', 'M4'];

// Rules award whole points, so fractions appear only in the weighted total.
const points = z.int().min(0).max(100);

// One finding, which explains where points came from.
const evidenceSchema = z.strictObject({
  // Fixed name of the rule, such as M2_SAFE_BROWSING_LISTED.
  ruleId: z.string().regex(/^M[1-4]_[A-Z0-9_]+$/, 'must look like M2_RULE_NAME'),
  // What the rule awards. 0 is for facts worth showing that add no risk.
  points,
  // A plain sentence from a fixed template, never written by the LLM.
  description: z.string().trim().min(1).max(500),
  // The link, domain or file it is about. This is untrusted text.
  subject: z.string().min(1).max(2048).optional(),
});

const commonFields = {
  module: z.enum(MODULES),
  evidence: z.array(evidenceSchema).max(200),
  explanation: z.string().trim().min(1).max(1000),
  // The facts the score was calculated from, so that it can be recalculated.
  observations: z.record(z.string(), z.json()),
};
const checkedAt = z.iso.datetime();

// The status decides whether there is a score. A check that didn't happen has
// null, not 0, so it can never be mistaken for a check that found nothing.
const moduleResultSchema = z
  .discriminatedUnion('status', [
    // The module checked everything it had to.
    z.strictObject({ ...commonFields, status: z.literal('APPLIED'), score: points, checkedAt }),
    // It checked only part, or the answer can't be relied on. It keeps the
    // points it did find.
    z.strictObject({
      ...commonFields,
      status: z.literal('INCONCLUSIVE'),
      score: points,
      checkedAt,
      evidence: commonFields.evidence.min(1, 'must say why the result is inconclusive'),
    }),
    // There was nothing to check, such as no link in the message.
    z.strictObject({
      ...commonFields,
      status: z.literal('NOT_APPLICABLE'),
      score: z.null(),
      checkedAt: z.null(),
    }),
    // An outside service was down or its quota was used up.
    z.strictObject({
      ...commonFields,
      status: z.literal('UNAVAILABLE'),
      score: z.null(),
      checkedAt,
    }),
    // Something went wrong in our own code.
    z.strictObject({ ...commonFields, status: z.literal('FAILED'), score: z.null(), checkedAt }),
  ])
  .superRefine((result, context) => {
    const addProblem = (path, message) => context.addIssue({ code: 'custom', path, message });

    result.evidence.forEach(({ ruleId }, index) => {
      if (!ruleId.startsWith(`${result.module}_`)) {
        addProblem(['evidence', index, 'ruleId'], `must belong to ${result.module}`);
      }
    });

    const hasPoints = result.evidence.some((item) => item.points > 0);
    if (result.score > 0 && !hasPoints) {
      addProblem(['evidence'], 'must explain a score above 0');
    }
    if (!result.score && hasPoints) {
      addProblem(['score'], 'must be above 0 when evidence has points');
    }
  });

// Checks a module's result and returns it. Throws if anything is wrong, so a
// faulty module can't quietly change a risk score.
function parseModuleResult(value) {
  const parsed = moduleResultSchema.safeParse(value);

  if (!parsed.success) {
    // Name the fields but not their values, which can contain message content.
    const problems = parsed.error.issues.map(
      (issue) => `  - ${issue.path.join('.') || 'result'}: ${issue.message}`,
    );
    throw new Error(`Invalid module result:\n${problems.join('\n')}`);
  }

  return parsed.data;
}

// Finds the result of one module. Throws if it is missing or there twice, so a
// forgotten module can't go unnoticed.
function findResult(results, module) {
  const matches = results.filter((result) => result.module === module);
  if (matches.length !== 1) {
    throw new Error(`Expected one result from ${module}, but got ${matches.length}`);
  }
  return matches[0];
}

module.exports = { MODULES, findResult, parseModuleResult };
