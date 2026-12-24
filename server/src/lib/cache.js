// Remembers answers from outside services in Redis. If Redis has a problem,
// everything still works, only slower.
function createCache(redis, logger) {
  return {
    async get(key) {
      try {
        const value = await redis.get(`cache:${key}`);
        return value === null ? null : JSON.parse(value);
      } catch (error) {
        logger.warn({ err: error }, 'Could not read from the cache');
        return null;
      }
    },

    async set(key, value, seconds) {
      try {
        await redis.set(`cache:${key}`, JSON.stringify(value), 'EX', seconds);
      } catch (error) {
        logger.warn({ err: error }, 'Could not write to the cache');
      }
    },
  };
}

module.exports = { createCache };
