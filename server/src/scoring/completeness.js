const { MODULES, findResult } = require('./module-result');

// NOT_APPLICABLE is complete: there was nothing to check, so nothing was missed.
const COMPLETE_STATUSES = ['APPLIED', 'NOT_APPLICABLE'];

// Tells whether every check could be done, and lists the ones that couldn't. A
// low score means much less when a check is missing, so the report has to say
// so. This never changes the score or the tier.
//
// Expects the checked results of M1 to M4 and of the community lookup (M5).
function assessCompleteness(results, community) {
  const statuses = [
    ...MODULES.map((module) => ({ module, status: findResult(results, module).status })),
    // A missed lookup counts too, because a match could have raised the tier.
    { module: 'M5', status: community.status },
  ];

  // Listing the good statuses, not the bad ones, means that a status added
  // later counts as incomplete until somebody decides otherwise.
  const incompleteChecks = statuses.filter(({ status }) => !COMPLETE_STATUSES.includes(status));

  return { isComplete: incompleteChecks.length === 0, incompleteChecks };
}

module.exports = { assessCompleteness };
