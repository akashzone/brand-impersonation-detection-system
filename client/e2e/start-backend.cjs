// Starts the real API and worker for the browser tests, with the test database.
const prepareDatabase = require('../../server/tests/helpers/database-setup');
const { emptyDatabase } = require('../../server/tests/helpers/database-cleaner');
const { createDatabase } = require('../../server/src/lib/database');
const { createModeratorService } = require('../../server/src/services/moderators');

async function main() {
  await prepareDatabase();
  Object.assign(process.env, {
    NODE_ENV: 'test',
    PORT: '4310',
    CLIENT_ORIGIN: 'http://localhost:4173',
    LOG_LEVEL: 'warn',
    // No outside service and no sandbox: the tests must work without them.
    GEMINI_API_KEY: '',
    SAFE_BROWSING_API_KEY: '',
    VIRUSTOTAL_API_KEY: '',
    SANDBOX_URL: 'http://127.0.0.1:9',
  });

  const database = createDatabase(process.env.DATABASE_URL);
  await emptyDatabase(database);
  await createModeratorService({ database }).setPassword('e2e', 'only-for-browser-tests');
  await database.$disconnect();

  const { createRedis } = require('../../server/src/lib/redis');
  const redis = createRedis(process.env.REDIS_URL, { info() {}, warn() {}, error() {} });
  await new Promise((resolve) => redis.once('ready', resolve));
  await redis.flushdb();
  redis.disconnect();

  require('../../server/src/server');
  require('../../server/src/worker');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
