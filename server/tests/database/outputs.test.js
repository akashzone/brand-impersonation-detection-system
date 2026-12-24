const request = require('supertest');
const sharp = require('sharp');
const { createApp } = require('../../src/app');
const { createDatabase } = require('../../src/lib/database');
const { runPipeline } = require('../../src/pipeline/run-pipeline');
const { createReportService } = require('../../src/services/reports');
const { createRetentionService } = require('../../src/services/retention');
const { emptyDatabase } = require('../helpers/database-cleaner');
const { fakeModules, result } = require('../helpers/fake-modules');
const { createTestLogger } = require('../helpers/test-logger');

const HOUR_MS = 60 * 60 * 1000;

describe('report outputs', () => {
  let database;
  let reports;
  let app;
  let log;
  let id;

  beforeAll(() => {
    database = createDatabase(process.env.DATABASE_URL);
    reports = createReportService({ database });
  });

  beforeEach(async () => {
    await emptyDatabase(database);
    log = createTestLogger();
    app = createApp({ clientOrigin: 'http://localhost:5173', logger: log.logger, database });

    const image = await sharp({
      create: { width: 64, height: 40, channels: 3, background: 'red' },
    })
      .jpeg()
      .toBuffer();
    const modules = fakeModules({
      m3: { score: () => result('M3', 85) },
      m4: { collect: async () => ({ screenshots: [{ url: 'https://evil.example/', image }] }) },
    });
    id = await reports.create({ message: 'hello' });
    await reports.complete(
      id,
      await runPipeline({ input: { message: 'hello' }, modules, logger: log.logger }),
    );
  });

  afterAll(() => database.$disconnect());

  const share = (days) => request(app).post(`/api/reports/${id}/share-links`).send({ days });
  const readShared = (token, path = '') => request(app).post(`/api/shared${path}`).send({ token });

  const isPdf = (response) => {
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.body.subarray(0, 5).toString()).toBe('%PDF-');
    expect(response.body.subarray(-6).toString()).toContain('EOF');
  };

  it('creates a PDF', async () => {
    isPdf(await request(app).get(`/api/reports/${id}/pdf`).buffer());
    const missing = '/api/reports/00000000-0000-4000-8000-000000000000/pdf';
    expect((await request(app).get(missing)).status).toBe(404);
  });

  it('shares a report without revealing its ID', async () => {
    const { status, body } = await share(7);
    expect(status).toBe(201);

    const shared = await readShared(body.token);

    expect(shared.status).toBe(200);
    expect(shared.body.score).toBe(26);
    expect(shared.text).not.toContain(id);
    expect(shared.headers['x-robots-tag']).toContain('noindex');
    const picture = { token: body.token, screenshotId: shared.body.screenshots[0].id };
    const { headers } = await request(app).post('/api/shared/screenshot').send(picture);
    expect(headers['content-type']).toBe('image/jpeg');
    isPdf(await readShared(body.token, '/pdf').buffer());
  });

  it('stores and logs no working token', async () => {
    const { token } = (await share(1)).body;
    await readShared(token);

    expect(token).toHaveLength(43);
    expect(JSON.stringify(await database.reportShareLink.findMany())).not.toContain(token);
    expect(log.output()).not.toContain(token);
  });

  it('keeps a shared report as long as its link, and not longer', async () => {
    await share(7);
    const { expiresAt } = await database.analysisReport.findUnique({ where: { id } });
    expect(expiresAt.getTime() - Date.now()).toBeGreaterThan(6.9 * 24 * HOUR_MS);

    await request(app).delete(`/api/reports/${id}/share-links`);
    const after = await database.analysisReport.findUnique({ where: { id } });
    expect(after.expiresAt.getTime() - Date.now()).toBeLessThan(24 * HOUR_MS + 1000);
  });

  it('cannot be kept forever by making new links', async () => {
    const createdAt = new Date(Date.now() - 5 * 24 * HOUR_MS);
    await database.analysisReport.update({ where: { id }, data: { createdAt } });

    const { expiresAt } = (await share(7)).body;

    // One day as usual and seven days for sharing, counted from the creation.
    expect(new Date(expiresAt).getTime()).toBe(createdAt.getTime() + 8 * 24 * HOUR_MS);
  });

  it('gives the same answer for wrong, expired and revoked links', async () => {
    const wrong = await readShared('a'.repeat(43));
    const { token } = (await share(1)).body;
    await database.reportShareLink.updateMany({ data: { expiresAt: new Date() } });
    const expired = await readShared(token);
    const { token: second } = (await share(1)).body;
    await request(app).delete(`/api/reports/${id}/share-links`);
    const revoked = await readShared(second);

    expect([wrong.status, expired.status, revoked.status]).toEqual([404, 404, 404]);
    expect(wrong.body).toEqual(expired.body);
    expect(wrong.body).toEqual(revoked.body);
    expect((await readShared('short')).status).toBe(400);
  });

  it.each([0, 8, 1.5, '7'])('refuses a link for %s days', async (days) => {
    expect((await share(days)).status).toBe(400);
  });

  it('deletes a report with everything that belongs to it', async () => {
    await share(1);

    expect((await request(app).delete(`/api/reports/${id}`)).status).toBe(204);

    for (const table of [
      'analysisReport',
      'moduleResult',
      'evidenceItem',
      'pageScreenshot',
      'reportShareLink',
    ]) {
      expect([table, await database[table].count()]).toEqual([table, 0]);
    }
  });

  describe('clean-up', () => {
    const cleanUp = (hoursLater) =>
      createRetentionService({
        database,
        reports,
        auditDays: 1,
        now: () => new Date(Date.now() + hoursLater * HOUR_MS),
      })();

    it('deletes only what has expired', async () => {
      await cleanUp(23);
      expect(await database.analysisReport.count()).toBe(1);
      await cleanUp(25);
      expect(await database.analysisReport.count()).toBe(0);
    });

    it('deletes the message of an analysis that never finished', async () => {
      const stuck = await reports.create({ message: 'private' });

      expect(await cleanUp(0.5)).toMatchObject({ stuck: 0 });
      expect(await cleanUp(2)).toMatchObject({ stuck: 1 });

      expect(await database.temporaryInput.count()).toBe(0);
      expect((await reports.getStatus(stuck)).status).toBe('FAILED');
    });

    it('deletes old audit records', async () => {
      await database.auditLog.create({ data: { action: 'X', targetType: 'X', actor: 'X' } });

      expect(await cleanUp(23)).toMatchObject({ auditLogs: 0 });
      expect(await cleanUp(25)).toMatchObject({ auditLogs: 1 });
    });
  });
});
