const { execFileSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');
const { createDatabase } = require('../../src/lib/database');

const SERVER_DIR = path.join(__dirname, '..', '..');
const TEST_DATABASE = 'impersonation_test';

// Runs once before all database tests.
module.exports = async () => {
  // Jest doesn't read .env by itself. Variables that are already set win.
  const envFile = path.join(SERVER_DIR, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const { DATABASE_URL, REDIS_URL } = process.env;
  if (!DATABASE_URL || !REDIS_URL) {
    throw new Error('Set DATABASE_URL and REDIS_URL in server/.env before running these tests');
  }

  const admin = createDatabase(DATABASE_URL);
  const found = await admin.$queryRaw`SELECT 1 FROM pg_database WHERE datname = ${TEST_DATABASE}`;
  if (found.length === 0) await admin.$executeRawUnsafe(`CREATE DATABASE ${TEST_DATABASE}`);
  await admin.$disconnect();

  // The tests inherit these two addresses.
  const testUrl = new URL(DATABASE_URL);
  testUrl.pathname = `/${TEST_DATABASE}`;
  process.env.DATABASE_URL = testUrl.href;
  const testRedis = new URL(REDIS_URL);
  testRedis.pathname = '/15';
  process.env.REDIS_URL = testRedis.href;

  execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], {
    cwd: SERVER_DIR,
    env: process.env,
    stdio: 'pipe',
  });
};
