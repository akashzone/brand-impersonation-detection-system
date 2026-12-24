const { Worker } = require('bullmq');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { QUEUE_NAME, createAnalysisQueue } = require('../../src/jobs/analysis-queue');
const { createAnalysisProcessor } = require('../../src/jobs/process-analysis');
const { createDatabase } = require('../../src/lib/database');
const { createRedis } = require('../../src/lib/redis');
const { createReportService } = require('../../src/services/reports');
const { emptyDatabase } = require('../helpers/database-cleaner');
const { fakeModules, result } = require('../helpers/fake-modules');
const { createTestLogger } = require('../helpers/test-logger');

const MESSAGE = 'private-message about a campaign';

describe('an analysis from start to finish', () => {
  let database;
  let redis;
  let workerRedis;
  let queue;
  let worker;
  let app;
  let log;
  let reports;

  beforeAll(async () => {
    log = createTestLogger();
    database = createDatabase(process.env.DATABASE_URL);
    redis = createRedis(process.env.REDIS_URL, log.logger);
    workerRedis = createRedis(process.env.REDIS_URL, log.logger, {
      enableOfflineQueue: true,
      maxRetriesPerRequest: null,
    });
    await new Promise((resolve) => redis.once('ready', resolve));
    await redis.flushdb();
    queue = createAnalysisQueue(redis);
    reports = createReportService({ database });
    app = createApp({
      clientOrigin: 'http://localhost:5173',
      logger: log.logger,
      database,
      redis,
      queue,
      rateLimitRedis: redis,
    });
  });

  beforeEach(() => emptyDatabase(database));

  afterEach(async () => {
    await worker?.close();
    worker = undefined;
  });

  afterAll(async () => {
    await queue.close();
    redis.disconnect();
    workerRedis.disconnect();
    await database.$disconnect();
  });

  function startWorker(modules) {
    const process = createAnalysisProcessor({ reports, modules, logger: log.logger });
    worker = new Worker(QUEUE_NAME, (job) => process(job.data.reportId), {
      connection: workerRedis,
    });
  }

  async function submitAndWait() {
    const { body } = await request(app).post('/api/analysis').send({ message: MESSAGE });
    for (let i = 0; i < 100; i += 1) {
      const { body: status } = await request(app).get(`/api/analysis/${body.id}`);
      if (status.status === 'COMPLETED') return body.id;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('The analysis did not finish');
  }

  it('saves the report, deletes the message and never logs it', async () => {
    startWorker(fakeModules({ m3: { score: () => result('M3', 100) } }));

    const id = await submitAndWait();
    const { status, body } = await request(app).get(`/api/reports/${id}`);

    expect(status).toBe(200);
    expect(body).toMatchObject({ id, score: 30, tier: 'UNVERIFIED', isComplete: true });
    expect(body.modules[0]).toMatchObject({ module: 'M3', points: 30 });
    expect(body.modules[0].evidence).toHaveLength(1);
    expect(JSON.stringify(body)).not.toContain('observations');
    expect(await database.temporaryInput.count()).toBe(0);
    expect(log.output()).not.toContain('private-message');
  });

  it('returns the pictures of a report, and only to that report', async () => {
    const picture = { url: 'https://a.example/', image: Buffer.from('picture') };
    const collect = async () => ({ screenshots: [picture] });
    startWorker(fakeModules({ m4: { collect } }));

    const id = await submitAndWait();
    const { screenshots } = (await request(app).get(`/api/reports/${id}`)).body;
    const path = `/api/reports/${id}/screenshots/${screenshots[0].id}`;

    expect(screenshots).toEqual([{ id: expect.any(String), url: picture.url }]);
    const response = await request(app).get(path);
    expect(response.headers['content-type']).toBe('image/jpeg');
    expect(response.body).toEqual(picture.image);
    const other = path.replace(id, '00000000-0000-4000-8000-000000000000');
    expect((await request(app).get(other)).status).toBe(404);
  });

  it('shows a report only when it is finished', async () => {
    const id = await reports.create({ message: MESSAGE });

    expect((await request(app).get(`/api/reports/${id}`)).status).toBe(404);
    expect((await request(app).get(`/api/analysis/${id}`)).body.status).toBe('QUEUED');
  });

  it('counts requests in Redis', async () => {
    await redis.flushdb();
    const { headers } = await request(app).get('/api/reports/00000000-0000-4000-8000-000000000000');

    expect(headers.ratelimit).toContain('r=599');
    const [key] = await redis.keys('limit:read:*');
    expect(await redis.get(key)).toBe('1');
    expect(await redis.pttl(key)).toBeGreaterThan(0);
  });

  it('hides a report that has expired', async () => {
    const id = await reports.create({ message: MESSAGE });
    await database.analysisReport.update({ where: { id }, data: { expiresAt: new Date(0) } });

    expect((await request(app).get(`/api/analysis/${id}`)).status).toBe(404);
  });

  it('deletes the message when the analysis fails', async () => {
    const id = await reports.create({ message: MESSAGE });

    await reports.fail(id);

    expect(await database.temporaryInput.count()).toBe(0);
    expect((await reports.getStatus(id)).status).toBe('FAILED');
    expect(await reports.start(id)).toBeNull();
  });
});
