const { gzipSync } = require('node:zlib');
const request = require('supertest');
const { createApp } = require('../../src/app');
const { createFakeServices } = require('../helpers/fake-services');
const { createTestLogger } = require('../helpers/test-logger');

const CLIENT_ORIGIN = 'http://localhost:5173';

function testApp(logger = createTestLogger().logger, services = createFakeServices()) {
  return createApp({ clientOrigin: CLIENT_ORIGIN, logger, ...services });
}

describe('unknown addresses', () => {
  it.each(['get', 'post', 'delete'])('are answered with JSON (%s)', async (method) => {
    const response = await request(testApp())[method]('/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.type).toBe('application/json');
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'This address does not exist.' },
    });
  });
});

describe('security headers', () => {
  it('are added to responses, including errors', async () => {
    const { headers } = await request(testApp()).get('/does-not-exist');

    expect(headers['content-security-policy']).toBe("default-src 'none';frame-ancestors 'none'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('no-referrer');
    expect(headers).toHaveProperty('strict-transport-security');
  });

  it('do not reveal that the API runs on Express', async () => {
    const { headers } = await request(testApp()).get('/');

    expect(headers).not.toHaveProperty('x-powered-by');
  });
});

describe('CORS', () => {
  it('lets our frontend read responses', async () => {
    const { headers } = await request(testApp()).get('/').set('Origin', CLIENT_ORIGIN);

    expect(headers['access-control-allow-origin']).toBe(CLIENT_ORIGIN);
  });

  it.each([
    'https://evil.example',
    'http://localhost:5174',
    'https://localhost:5173',
    'http://localhost:5173.evil.example',
    'null',
  ])('gives no permission to %s', async (origin) => {
    const { headers } = await request(testApp()).get('/').set('Origin', origin);

    expect(headers).not.toHaveProperty('access-control-allow-origin');
  });

  it.each([
    [CLIENT_ORIGIN, CLIENT_ORIGIN],
    ['https://evil.example', undefined],
  ])('answers the browser check before a JSON request from %s', async (origin, allowed) => {
    const { headers } = await request(testApp())
      .options('/')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');

    expect(headers['access-control-allow-origin']).toBe(allowed);
  });
});

describe('JSON request bodies', () => {
  // No route reads a body yet, so an accepted body ends in a 404.
  it('are accepted below the size limit', async () => {
    const response = await request(testApp())
      .post('/')
      .send({ text: 'a'.repeat(90 * 1024) });

    expect(response.status).toBe(404);
  });

  it('are rejected above the size limit, in a way our frontend can read', async () => {
    const response = await request(testApp())
      .post('/')
      .set('Origin', CLIENT_ORIGIN)
      .send({ text: 'a'.repeat(101 * 1024) });

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(response.headers['access-control-allow-origin']).toBe(CLIENT_ORIGIN);
  });

  it('are rejected if they are small only because they are compressed', async () => {
    const compressed = gzipSync(JSON.stringify({ text: 'a'.repeat(5 * 1024 * 1024) }));
    expect(compressed.length).toBeLessThan(10 * 1024);

    const upload = request(testApp())
      .post('/')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip');
    upload.write(compressed);
    const response = await upload;

    expect(response.status).toBe(413);
  });

  it('are rejected if the JSON is broken, without repeating it', async () => {
    const response = await request(testApp())
      .post('/')
      .set('Content-Type', 'application/json')
      .send('{"text": private-message');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { code: 'BAD_REQUEST', message: 'Bad Request' } });
  });
});

describe('request logging', () => {
  it('writes one line per request, with the ID that the visitor receives', async () => {
    const { logger, lines } = createTestLogger();

    const response = await request(testApp(logger)).get('/some/page?token=private');

    expect(lines()).toEqual([
      {
        level: 'info',
        time: expect.any(String),
        requestId: response.headers['x-request-id'],
        method: 'GET',
        path: '/some/page',
        statusCode: 404,
        durationMs: expect.any(Number),
        msg: 'Request completed',
      },
    ]);
  });

  it('gives every request a new ID and ignores one sent by the visitor', async () => {
    const app = testApp();

    const first = await request(app).get('/').set('X-Request-Id', 'chosen-by-visitor');
    const second = await request(app).get('/').set('X-Request-Id', 'chosen-by-visitor');

    const ids = [first, second].map((response) => response.headers['x-request-id']);
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids[0]).not.toBe(ids[1]);
    expect(ids).not.toContain('chosen-by-visitor');
  });

  it.each([
    ['accepted', JSON.stringify({ note: 'private-message' })],
    ['broken', '{"note": private-message'],
    ['too large', JSON.stringify({ note: 'private-message'.repeat(10_000) })],
  ])('never includes the request body (%s)', async (_name, body) => {
    const { logger, lines, output } = createTestLogger();

    await request(testApp(logger)).post('/').set('Content-Type', 'application/json').send(body);

    expect(lines()).toHaveLength(1);
    expect(output()).not.toContain('private-message');
  });
});

describe('GET /api/health', () => {
  it('answers 200 when both services work', async () => {
    const response = await request(testApp()).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({ status: 'ok', services: { database: 'up', redis: 'up' } });
  });

  it('answers 503 when one is down, and keeps the reason in the log', async () => {
    const { logger, output } = createTestLogger();
    const services = createFakeServices();
    services.redis.ping.mockRejectedValue(new Error('refused by 10.0.0.5:6379'));

    const response = await request(testApp(logger, services)).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'unavailable',
      services: { database: 'up', redis: 'down' },
    });
    expect(output()).toContain('10.0.0.5');
  });
});
