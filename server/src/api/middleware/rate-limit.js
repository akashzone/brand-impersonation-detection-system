const { rateLimit } = require('express-rate-limit');
const { AppError } = require('../../lib/errors');
const { RedisRateStore } = require('../../lib/redis-rate-store');

// Creates limiters that count requests per visitor address. Counts are kept in
// Redis, so they survive a restart. Tests pass no Redis and count in memory.
function createRateLimiters({ redis }) {
  return function limiter(name, { limit, windowMs }) {
    return rateLimit({
      windowMs,
      limit,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      // If Redis is down, let requests through. Submitting needs Redis anyway,
      // and reading a finished report should still work.
      passOnStoreError: true,
      store: redis ? new RedisRateStore(redis, name) : undefined,
      handler: (_req, _res, next) =>
        next(new AppError(429, 'TOO_MANY_REQUESTS', 'Too many requests. Please try again later.')),
    });
  };
}

module.exports = { createRateLimiters };
