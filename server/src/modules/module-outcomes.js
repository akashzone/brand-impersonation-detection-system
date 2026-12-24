// Results for modules that have no score, so that every module words them alike.
function unscored(module, status, explanation, { observations = {}, evidence = [], checkedAt }) {
  return {
    module,
    status,
    score: null,
    evidence,
    explanation,
    observations,
    checkedAt: status === 'NOT_APPLICABLE' ? null : checkedAt,
  };
}

function notApplicable(module, explanation) {
  return unscored(module, 'NOT_APPLICABLE', explanation, {});
}

function unavailable(module, explanation, options) {
  return unscored(module, 'UNAVAILABLE', explanation, options);
}

function failed(module, checkedAt) {
  return unscored(module, 'FAILED', 'This module stopped because of an unexpected error.', {
    checkedAt,
  });
}

module.exports = { failed, notApplicable, unavailable };
