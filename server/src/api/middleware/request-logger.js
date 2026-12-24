const { randomUUID } = require('node:crypto');

// Gives each request its own logger, req.log, and logs one line at the end.
function requestLogger(logger) {
  return (req, res, next) => {
    // We always create the ID ourselves. One sent by the visitor could be
    // chosen to confuse our logs.
    const requestId = randomUUID();
    res.set('X-Request-Id', requestId);

    // These fields appear on every line written with req.log. req.path leaves
    // out the query string, which may contain private data.
    req.log = logger.child({ requestId, method: req.method, path: req.path });

    const startedAt = performance.now();

    // 'close' also happens when the visitor disconnects before the answer is
    // complete. 'finish' would miss those requests.
    res.once('close', () => {
      const durationMs = Math.round(performance.now() - startedAt);
      if (res.writableFinished) {
        req.log.info({ statusCode: res.statusCode, durationMs }, 'Request completed');
      } else {
        req.log.warn({ durationMs }, 'Connection closed before the answer was complete');
      }
    });

    next();
  };
}

module.exports = { requestLogger };
