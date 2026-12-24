const request = require('supertest');
const { createApp } = require('../../src/app');
const { createFakeServices } = require('../helpers/fake-services');
const { createTestLogger } = require('../helpers/test-logger');

const REPORT_ID = '7f0c8f0e-3f0b-4b55-9d55-2f4b8c1f7a10';

describe('POST /api/analysis', () => {
  let services;
  let queue;
  let log;
  let app;

  beforeEach(() => {
    log = createTestLogger();
    services = createFakeServices();
    services.database.analysisReport = {
      create: jest.fn().mockResolvedValue({ id: REPORT_ID }),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      findFirst: jest.fn().mockResolvedValue(null),
    };
    queue = { add: jest.fn().mockResolvedValue() };
    app = createApp({
      clientOrigin: 'http://localhost:5173',
      logger: log.logger,
      ...services,
      queue,
    });
  });

  const submit = (body) => request(app).post('/api/analysis').send(body);

  it('accepts a message and queues only its ID', async () => {
    const response = await submit({ message: ' private-message ', senderEmail: 'a@b.example' });

    expect(response.status).toBe(202);
    expect(response.body).toEqual({ id: REPORT_ID, status: 'QUEUED' });
    expect(response.headers.location).toBe(`/api/analysis/${REPORT_ID}`);
    expect(queue.add).toHaveBeenCalledWith(REPORT_ID);
    expect(log.output()).not.toContain('private-message');
  });

  it.each([
    ['no message', {}],
    ['an empty message', { message: '   ' }],
    ['a message that is too long', { message: 'a'.repeat(20_001) }],
    ['a message that is not text', { message: { $gt: '' } }],
    ['a wrong email address', { message: 'hello', senderEmail: 'private-address' }],
    ['an unknown field', { message: 'hello', score: 0 }],
  ])('refuses %s', async (_name, body) => {
    const response = await submit(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_INPUT');
    expect(response.text).not.toContain('private');
    expect(services.database.analysisReport.create).not.toHaveBeenCalled();
  });

  describe('with a screenshot', () => {
    const PNG = Buffer.from('89504e470d0a1a0a00', 'hex');
    const upload = (buffer, name = 'a.png') =>
      request(app).post('/api/analysis/screenshot').attach('screenshot', buffer, name);

    it('accepts an image', async () => {
      const response = await upload(PNG).field('senderEmail', '');

      expect(response.status).toBe(202);
      const { data } = services.database.analysisReport.create.mock.calls[0][0];
      expect(data.input.create.screenshot).toEqual(PNG);
    });

    it.each([
      ['a program named like an image', () => upload(Buffer.from('MZ program')), 415],
      ['an SVG, which can contain scripts', () => upload(Buffer.from('<svg/>'), 'a.svg'), 415],
      ['a file above 5 MB', () => upload(Buffer.alloc(5 * 1024 * 1024 + 1)), 413],
      ['two files', () => upload(PNG).attach('screenshot', PNG, 'b.png'), 400],
      ['no file', () => request(app).post('/api/analysis/screenshot').field('x', '1'), 400],
    ])('refuses %s', async (_name, send, status) => {
      expect((await send()).status).toBe(status);
      expect(queue.add).not.toHaveBeenCalled();
    });
  });

  it('deletes the message again when the queue is down', async () => {
    queue.add.mockRejectedValue(new Error('refused'));

    const response = await submit({ message: 'hello' });

    expect(response.status).toBe(503);
    expect(services.database.analysisReport.deleteMany).toHaveBeenCalledWith({
      where: { id: REPORT_ID },
    });
  });

  it('limits how many messages one visitor can submit', async () => {
    const statuses = [];
    for (let i = 0; i < 21; i += 1) statuses.push((await submit({ message: 'hi' })).status);

    expect(statuses.slice(0, 20)).toEqual(Array(20).fill(202));
    expect(statuses[20]).toBe(429);
  });

  it.each(['/api/analysis/', '/api/reports/'])('answers 404 or 400 below %s', async (path) => {
    expect((await request(app).get(path + REPORT_ID)).status).toBe(404);
    expect((await request(app).get(`${path}1`)).status).toBe(400);
  });
});
