// Keeps request counts in Redis for express-rate-limit. A count disappears by
// itself when its time window ends.
class RedisRateStore {
  constructor(redis, name) {
    this.redis = redis;
    this.prefix = `limit:${name}:`;
  }

  init({ windowMs }) {
    this.windowMs = windowMs;
  }

  async increment(key) {
    const name = this.prefix + key;
    // One transaction, so a count can never be left without an end time.
    const replies = await this.redis
      .multi()
      .incr(name)
      .pexpire(name, this.windowMs, 'NX')
      .pttl(name)
      .exec();
    for (const [error] of replies) if (error) throw error;

    const [[, totalHits], , [, remainingMs]] = replies;
    return { totalHits, resetTime: new Date(Date.now() + remainingMs) };
  }

  async decrement(key) {
    await this.redis.decr(this.prefix + key);
  }

  async resetKey(key) {
    await this.redis.del(this.prefix + key);
  }
}

module.exports = { RedisRateStore };
