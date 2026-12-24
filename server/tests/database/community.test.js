const request = require('supertest');
const { createApp } = require('../../src/app');
const { createDatabase } = require('../../src/lib/database');
const { createCommunityModule } = require('../../src/modules/m5-community');
const { emptyTargets } = require('../../src/modules/targets');
const { createModeratorService } = require('../../src/services/moderators');
const { emptyDatabase } = require('../helpers/database-cleaner');
const { createTestLogger } = require('../helpers/test-logger');

const ORIGIN = 'http://localhost:5173';
const PASSWORD = 'made-up-for-this-test';
const REPORT = {
  type: 'DOMAIN',
  value: 'evil-deals.xyz',
  category: 'FITNESS',
  description: 'Asked for a deposit before any contract.',
  evidence: 'Email of 3 December, private-evidence.',
};
const PUBLISH = {
  decision: 'PUBLISH',
  note: 'Checked the email headers.',
  publicSummary: 'Several creators were asked for a deposit.',
  isIndependent: true,
};

describe('community database and moderation', () => {
  let database;
  let app;
  let log;
  let agent;

  beforeAll(() => {
    database = createDatabase(process.env.DATABASE_URL);
  });

  beforeEach(async () => {
    await emptyDatabase(database);
    log = createTestLogger();
    app = createApp({
      clientOrigin: ORIGIN,
      logger: log.logger,
      database,
      trustedProxies: 1,
      secureCookies: false,
    });
    await createModeratorService({ database }).setPassword('mod', PASSWORD);
    agent = request.agent(app);
    await agent.post('/api/moderation/sign-in').send({ username: 'mod', password: PASSWORD });
  });

  afterAll(() => database.$disconnect());

  // Each visitor has another address.
  const submit = (changes, visitor = '1.1.1.1') =>
    request(app)
      .post('/api/community/reports')
      .set('X-Forwarded-For', visitor)
      .send({ ...REPORT, ...changes });
  const search = async () =>
    (
      await request(app)
        .post('/api/community/search')
        .send({ type: REPORT.type, value: REPORT.value })
    ).body;
  const lookUp = () =>
    createCommunityModule({ database }).collect({
      ...emptyTargets(),
      urls: ['https://www.evil-deals.xyz/form'],
    });
  const decide = (id, body) => agent.post(`/api/moderation/reports/${id}/decisions`).send(body);

  async function submitted(visitor) {
    await submit({}, visitor);
    const { body } = await agent.get('/api/moderation/reports');
    return body.reports.at(-1).id;
  }

  async function publish(visitor, changes) {
    const id = await submitted(visitor);
    await decide(id, { decision: 'START_REVIEW', note: 'Looking at it.' });
    const response = await decide(id, { ...PUBLISH, ...changes });
    expect(response.status).toBe(200);
    return id;
  }

  describe('an unpublished report', () => {
    it.each([
      ['submitted', []],
      ['under review', ['START_REVIEW']],
      ['rejected', ['START_REVIEW', 'REJECT']],
    ])('has no effect when it is %s', async (_name, decisions) => {
      const id = await submitted();
      for (const decision of decisions) {
        expect((await decide(id, { decision, note: 'A reason.' })).status).toBe(200);
      }

      expect(await lookUp()).toEqual({ status: 'APPLIED', matches: [] });
      expect((await search()).reports).toEqual([]);
    });
  });

  it('uses a report once it is published', async () => {
    await publish();

    expect((await lookUp()).matches).toEqual([{ entity: 'evil-deals.xyz', independentReports: 1 }]);
    const { reports } = await search();
    expect(reports).toEqual([
      {
        category: 'FITNESS',
        publicSummary: PUBLISH.publicSummary,
        publishedAt: expect.any(String),
      },
    ]);
  });

  it('counts only reports that a moderator confirmed as independent', async () => {
    await publish('1.1.1.1');
    await publish('2.2.2.2');
    await publish('3.3.3.3', { isIndependent: false });

    expect((await lookUp()).matches[0].independentReports).toBe(2);
  });

  it('has no effect after a takedown, and keeps the whole history', async () => {
    const id = await publish();
    await decide(id, { decision: 'TAKE_DOWN', note: 'The owner proved that it is wrong.' });

    expect((await lookUp()).matches).toEqual([]);
    const { body } = await agent.get(`/api/moderation/reports/${id}`);
    expect(body.reviews.map(({ decision }) => decision)).toEqual([
      'START_REVIEW',
      'PUBLISH',
      'TAKE_DOWN',
    ]);
    expect(body.reviews[0].moderator).toBe('mod');
    expect(await database.auditLog.count({ where: { targetId: id } })).toBe(3);
  });

  it('refuses decisions that skip a step', async () => {
    const id = await submitted();

    expect((await decide(id, PUBLISH)).status).toBe(409);
    expect((await decide(id, { decision: 'TAKE_DOWN', note: 'reason' })).status).toBe(409);
    expect((await decide(id, { decision: 'REJECT' })).status).toBe(400); // no note
    expect(await database.moderationReview.count()).toBe(0);
  });

  it('accepts one report for each visitor and entity', async () => {
    expect((await submit()).status).toBe(201);
    expect((await submit({ value: 'www.EVIL-deals.xyz' })).status).toBe(409);
    expect((await submit({}, '2.2.2.2')).status).toBe(201);
    expect(await database.communityEntity.count()).toBe(1);

    const [report] = await database.communityReport.findMany();
    expect(JSON.stringify(report)).not.toContain('1.1.1.1');
  });

  it.each([
    ['a real brand', { value: 'nike.com' }, 422],
    ['an email service', { value: 'gmail.com' }, 422],
    ['something that is not a domain', { value: 'hello there' }, 400],
    ['a report without evidence', { evidence: '' }, 400],
    ['a status chosen by the visitor', { status: 'PUBLISHED' }, 400],
  ])('refuses %s', async (_name, changes, status) => {
    expect((await submit(changes)).status).toBe(status);
    expect(await database.communityReport.count()).toBe(0);
  });

  it('handles correction requests', async () => {
    const body = {
      type: 'DOMAIN',
      value: REPORT.value,
      explanation: 'This is my own shop.',
      contact: 'owner@evil-deals.xyz',
    };
    const send = () => request(app).post('/api/community/corrections').send(body);
    expect((await send()).status).toBe(404); // nothing is published yet

    await publish();
    expect((await send()).status).toBe(201);
    const [{ id }] = (await agent.get('/api/moderation/corrections')).body.corrections;
    const path = `/api/moderation/corrections/${id}/resolve`;
    expect((await agent.post(path).send({ resolution: 'Taken down.' })).status).toBe(204);

    expect((await agent.get('/api/moderation/corrections')).body.corrections).toEqual([]);
    expect((await database.correctionRequest.findFirst()).contact).toBeNull();
  });

  describe('sign-in', () => {
    const paths = [
      ['get', '/reports'],
      ['get', '/me'],
      ['get', '/corrections'],
      ['post', '/reports/7f0c8f0e-3f0b-4b55-9d55-2f4b8c1f7a10/decisions'],
      ['post', '/corrections/7f0c8f0e-3f0b-4b55-9d55-2f4b8c1f7a10/resolve'],
      ['post', '/sign-out'],
    ];

    it.each(paths)('is needed for %s %s', async (method, path) => {
      expect((await request(app)[method](`/api/moderation${path}`)).status).toBe(401);
    });

    it.each([
      ['mod', 'wrong'],
      ['nobody', PASSWORD],
    ])('refuses %s with "%s" in the same way', async (username, password) => {
      const response = await request(app)
        .post('/api/moderation/sign-in')
        .send({ username, password });

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('WRONG_CREDENTIALS');
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('sets a cookie that scripts and other websites cannot use', async () => {
      const { headers } = await request(app)
        .post('/api/moderation/sign-in')
        .send({ username: 'mod', password: PASSWORD });

      expect(headers['set-cookie'][0]).toMatch(/HttpOnly; SameSite=Strict/);
      const token = /=([^;]+)/.exec(headers['set-cookie'][0])[1];
      expect(JSON.stringify(await database.moderatorSession.findMany())).not.toContain(token);
      expect(log.output()).not.toContain(PASSWORD);
    });

    it('limits how often passwords can be tried', async () => {
      const statuses = [];
      for (let i = 0; i < 11; i += 1) {
        const response = await request(app)
          .post('/api/moderation/sign-in')
          .set('X-Forwarded-For', '9.9.9.9')
          .send({ username: 'mod', password: 'wrong' });
        statuses.push(response.status);
      }

      expect(statuses.at(-1)).toBe(429);
    });

    it('refuses requests from another website', async () => {
      const response = await agent
        .post('/api/moderation/sign-out')
        .set('Origin', 'https://evil.example');

      expect(response.status).toBe(403);
      expect((await agent.get('/api/moderation/me')).status).toBe(200);
    });

    it('ends with sign-out, after eight hours, and with a new password', async () => {
      const second = request.agent(app);
      await second.post('/api/moderation/sign-in').send({ username: 'mod', password: PASSWORD });
      await second.post('/api/moderation/sign-out');
      expect((await second.get('/api/moderation/me')).status).toBe(401);

      expect((await agent.get('/api/moderation/me')).status).toBe(200);
      await database.moderatorSession.updateMany({ data: { expiresAt: new Date() } });
      expect((await agent.get('/api/moderation/me')).status).toBe(401);

      await createModeratorService({ database }).setPassword('mod', 'another-one');
      expect(await database.moderatorSession.count()).toBe(0);
    });
  });
});
