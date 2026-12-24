const CHECK_TIMEOUT_MS = 2_000;

// Rejects if the check takes too long. The check itself can't be cancelled,
// but we stop waiting for it.
async function withTimeout(check, timeoutMs) {
  let timer;
  const timeout = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`No answer within ${timeoutMs} ms`)), timeoutMs);
  });

  try {
    return await Promise.race([check(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// Asks PostgreSQL and Redis for a trivial answer, both at the same time.
// Returns 'up' or 'down' for each. The reason for a failure is only logged.
async function checkHealth({ database, redis, logger, timeoutMs = CHECK_TIMEOUT_MS }) {
  async function check(service, ask) {
    try {
      await withTimeout(ask, timeoutMs);
      return 'up';
    } catch (error) {
      logger.warn({ err: error, service }, 'Health check failed');
      return 'down';
    }
  }

  const [databaseStatus, redisStatus] = await Promise.all([
    check('database', async () => database.$queryRaw`SELECT 1`),
    check('redis', async () => redis.ping()),
  ]);

  return {
    healthy: databaseStatus === 'up' && redisStatus === 'up',
    services: { database: databaseStatus, redis: redisStatus },
  };
}

module.exports = { checkHealth };
