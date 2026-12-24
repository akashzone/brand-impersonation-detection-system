const { unavailable } = require('../../src/modules/module-outcomes');

// Stands in for a module that is not built or is switched off. It says
// UNAVAILABLE, never NOT_APPLICABLE, so the report shows that it is missing.
function placeholderModule(id, reason, now = () => new Date()) {
  return {
    id,
    timeoutMs: 1_000,
    collect: async () => ({ checkedAt: now().toISOString() }),
    merge: (first) => first,
    score: ({ checkedAt }) => unavailable(id, reason, { checkedAt }),
  };
}

function placeholderCommunity() {
  return {
    id: 'M5',
    timeoutMs: 1_000,
    collect: async () => ({ status: 'UNAVAILABLE' }),
    merge: (first) => first,
  };
}

module.exports = { placeholderCommunity, placeholderModule };
