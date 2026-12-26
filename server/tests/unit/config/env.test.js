const { loadEnv } = require('../../../src/config/env');

// The settings that have no default.
const REQUIRED = {
  DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5433/name',
  REDIS_URL: 'redis://127.0.0.1:6380',
};

describe('loadEnv', () => {
  it('uses safe defaults when nothing is set', () => {
    expect(loadEnv(REQUIRED)).toEqual({
      ...REQUIRED,
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: 4300,
      CLIENT_ORIGIN: 'http://localhost:5173',
      LOG_LEVEL: 'info',
      GEMINI_MODEL: 'gemini-3.5-flash-lite',
      TRUSTED_PROXIES: 0,
      REPORT_RETENTION_HOURS: 24,
      AUDIT_RETENTION_DAYS: 180,
      SANDBOX_URL: 'http://127.0.0.1:8090',
    });
  });

  it('reads the given values and converts the port to a number', () => {
    const env = loadEnv({
      ...REQUIRED,
      NODE_ENV: 'development',
      HOST: '0.0.0.0',
      PORT: '8080',
      CLIENT_ORIGIN: 'https://example.com',
      LOG_LEVEL: 'debug',
    });

    expect(env).toMatchObject({
      ...REQUIRED,
      NODE_ENV: 'development',
      HOST: '0.0.0.0',
      PORT: 8080,
      CLIENT_ORIGIN: 'https://example.com',
      LOG_LEVEL: 'debug',
    });
  });

  it.each(['1', '65535'])('accepts the port %s', (port) => {
    expect(loadEnv({ ...REQUIRED, PORT: port }).PORT).toBe(Number(port));
  });

  it.each(['', '0', '65536', '-1', '3000.5', '0x50', 'abc', '3000 '])(
    'rejects the port "%s"',
    (port) => {
      expect(() => loadEnv({ PORT: port })).toThrow('PORT must be a whole number');
    },
  );

  it('rejects an unknown NODE_ENV', () => {
    expect(() => loadEnv({ NODE_ENV: 'prod' })).toThrow('NODE_ENV must be development');
  });

  it('rejects an unknown LOG_LEVEL', () => {
    expect(() => loadEnv({ LOG_LEVEL: 'loud' })).toThrow('LOG_LEVEL must be debug');
  });

  it('rejects a blank HOST', () => {
    expect(() => loadEnv({ HOST: '  ' })).toThrow('HOST must not be empty');
  });

  it.each([
    '',
    '*',
    'null',
    'localhost:5173',
    'http://localhost:5173/',
    'https://example.com/app',
    'https://user:pass@example.com',
    'ftp://example.com',
  ])('rejects the client origin "%s"', (origin) => {
    expect(() => loadEnv({ CLIENT_ORIGIN: origin })).toThrow('CLIENT_ORIGIN must be a web address');
  });

  it.each(['DATABASE_URL', 'REDIS_URL'])('requires %s', (name) => {
    expect(() => loadEnv({ ...REQUIRED, [name]: undefined })).toThrow(`${name} must be set`);
  });

  it.each([
    ['DATABASE_URL', ''],
    ['DATABASE_URL', 'mysql://user:secret@127.0.0.1/name'],
    ['DATABASE_URL', '127.0.0.1:5433/secret'],
    ['REDIS_URL', 'http://:secret@127.0.0.1:6380'],
  ])('rejects a wrong %s without showing it', (name, value) => {
    const load = () => loadEnv({ ...REQUIRED, [name]: value });

    expect(load).toThrow(`${name} must be set`);
    expect(load).not.toThrow(/secret/);
  });

  it('treats an empty API key as missing', () => {
    expect(loadEnv({ ...REQUIRED, GEMINI_API_KEY: ' ' }).GEMINI_API_KEY).toBeUndefined();
  });

  it('reports every problem in one error', () => {
    const load = () => loadEnv({ NODE_ENV: 'prod', HOST: '', PORT: 'abc' });

    expect(load).toThrow(/NODE_ENV[^]*HOST[^]*PORT/);
  });

  it('does not show the rejected value, which could be a secret', () => {
    const load = () => loadEnv({ NODE_ENV: 'secret-one', PORT: 'secret-two' });

    expect(load).toThrow('Invalid environment settings');
    expect(load).not.toThrow(/secret/);
  });

  it('leaves out variables that are not in the schema', () => {
    expect(loadEnv({ ...REQUIRED, PATH: '/usr/bin' })).not.toHaveProperty('PATH');
  });

  it('returns settings that cannot be changed', () => {
    expect(Object.isFrozen(loadEnv(REQUIRED))).toBe(true);
  });
});
