const Redis = require('ioredis');

// Connects to Redis in the background and keeps retrying if it is down.
// Call disconnect() on the result when finished.
function createRedis(url, logger, options = {}) {
  const redis = new Redis(url, {
    // Fail straight away while Redis is down, instead of holding commands
    // back until it returns.
    enableOfflineQueue: false,
    ...options,
  });

  // Every failed retry reports an error. We log only the first one, so that
  // an outage doesn't fill the log.
  let isDown = false;
  redis.on('error', (error) => {
    if (!isDown) {
      logger.error({ err: error }, 'Redis connection failed, retrying in the background');
    }
    isDown = true;
  });
  redis.on('ready', () => {
    isDown = false;
    logger.info('Redis connected');
  });

  return redis;
}

module.exports = { createRedis };
