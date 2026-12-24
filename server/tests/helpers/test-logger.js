const { createLogger } = require('../../src/lib/logger');

// The real logger, but writing to memory so tests can read the exact output.
function createTestLogger({ level = 'debug' } = {}) {
  const written = [];
  const logger = createLogger({ level }, { write: (line) => written.push(line) });

  return {
    logger,
    output: () => written.join(''),
    lines: () => written.map((line) => JSON.parse(line)),
  };
}

module.exports = { createTestLogger };
