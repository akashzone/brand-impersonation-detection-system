const request = require('supertest');
const { createApp } = require('../../src/app');
const { createDatabase } = require('../../src/lib/database');
const { createRedis } = require('../../src/lib/redis');
const { createTestLogger } = require('../helpers/test-logger');

// Nothing listens on port 1, so connections are refused straight away.
const NO_DATABASE = 'postgresql://user:fake-secret@127.0.0.1:1/none';
const NO_REDIS = 'redis://:fake-secret@127.0.0.1:1';

describe('GET /api/health with real connections', () => {
  const { DATABASE_URL, REDIS_URL } = process.env;
  let database;
  let redis;
  let log;

  beforeAll(() => {
    if (!DATABASE_URL || !REDIS_URL) {
      throw new Error('Set DATABASE_URL and REDIS_URL in server/.env before running these tests');
    }
  });

  beforeEach(() => {
    log = createTestLogger();
  });

  afterEach(async () => {
    redis?.disconnect();
    await database?.$disconnect();
  });

  function getHealth() {
    const app = createApp({
      clientOrigin: 'http://localhost:5173',
      logger: log.logger,
      database,
      redis,
    });
    return request(app).get('/api/health');
  }

  it('reports both services as up', async () => {
    database = createDatabase(DATABASE_URL);
    redis = createRedis(REDIS_URL, log.logger);
    await new Promise((resolve) => redis.once('ready', resolve));

    const response = await getHealth();

    expect(response.status).toBe(200);
    expect(response.body.services).toEqual({ database: 'up', redis: 'up' });
  });

  it('reports both as down, without showing or logging a password', async () => {
    database = createDatabase(NO_DATABASE);
    redis = createRedis(NO_REDIS, log.logger);
    await new Promise((resolve) => redis.once('error', resolve));

    const response = await getHealth();

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'unavailable',
      services: { database: 'down', redis: 'down' },
    });
    expect(log.output()).toContain('Redis connection failed');
    expect(log.output()).not.toContain('fake-secret');
  });
});
