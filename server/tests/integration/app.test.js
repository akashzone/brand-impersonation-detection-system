const { gzipSync } = require('node:zlib');
const request = require('supertest');
const { createApp } = require('../../src/app');

const CLIENT_ORIGIN = 'http://localhost:5173';

function testApp() {
  return createApp({ clientOrigin: CLIENT_ORIGIN });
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
