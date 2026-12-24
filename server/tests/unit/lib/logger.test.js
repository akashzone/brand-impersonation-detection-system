const { createTestLogger } = require('../../helpers/test-logger');

const SECRET = 'fake-secret-123';

describe('createLogger', () => {
  it('writes one JSON object per line', () => {
    const { logger, lines } = createTestLogger();

    logger.info({ jobId: 7 }, 'Job started');

    expect(lines()).toEqual([
      { level: 'info', time: expect.any(String), jobId: 7, msg: 'Job started' },
    ]);
    expect(new Date(lines()[0].time).toISOString()).toBe(lines()[0].time);
  });

  it('leaves out messages below the chosen level', () => {
    const { logger, lines } = createTestLogger({ level: 'warn' });

    logger.info('not written');
    logger.warn('written');

    expect(lines().map((line) => line.msg)).toEqual(['written']);
  });

  it('keeps text with line breaks on one line, so nobody can fake a log entry', () => {
    const { logger, output } = createTestLogger();

    logger.info({ path: '/a\n{"level":"error"}' }, 'first\nsecond');

    expect(output().trimEnd()).not.toContain('\n');
  });
});

describe('sensitive fields', () => {
  it.each([
    'password',
    'secret',
    'token',
    'apiKey',
    'authorization',
    'cookie',
    'email',
    'senderEmail',
    'text',
    'messageText',
    'body',
  ])('hides %s at the top level and up to two objects deep', (name) => {
    const { logger, lines, output } = createTestLogger();

    logger.info({ [name]: SECRET, a: { [name]: SECRET, b: { [name]: SECRET } } });

    expect(output()).not.toContain(SECRET);
    expect(lines()[0]).toMatchObject({
      [name]: '[hidden]',
      a: { [name]: '[hidden]', b: { [name]: '[hidden]' } },
    });
  });

  it('hides them in fields that are added to every line', () => {
    const { logger, output } = createTestLogger();

    logger.child({ token: SECRET, user: { token: SECRET } }).info('hello');

    expect(output()).toContain('[hidden]');
    expect(output()).not.toContain(SECRET);
  });

  it('does not change the original object', () => {
    const { logger } = createTestLogger();
    const settings = { service: { apiKey: SECRET } };

    logger.info(settings);

    expect(settings).toEqual({ service: { apiKey: SECRET } });
  });
});

describe('errors', () => {
  it('keeps the useful details', () => {
    const { logger, lines } = createTestLogger();
    const error = Object.assign(new TypeError('failed'), { code: 'E_TEST' });

    logger.error({ err: error });

    expect(lines()[0].err).toEqual({
      type: 'TypeError',
      message: 'failed',
      code: 'E_TEST',
      stack: error.stack,
    });
  });

  it('leaves out extra data that libraries attach', () => {
    const { logger, output } = createTestLogger();
    const cause = Object.assign(new Error('refused'), { request: { key: SECRET } });
    const error = Object.assign(new Error('lookup failed', { cause }), {
      config: { headers: { 'x-apikey': SECRET } },
    });

    logger.error({ err: error });
    logger.error(error);

    expect(output()).toContain('refused');
    expect(output()).not.toContain(SECRET);
  });

  it('copes with an error that is its own cause', () => {
    const { logger, lines } = createTestLogger();
    const error = new Error('loop');
    error.cause = error;

    logger.error({ err: error });

    expect(lines()).toHaveLength(1);
  });

  it.each([SECRET, null, undefined, { key: SECRET }])(
    'does not write a thrown value that is not an Error (%p)',
    (value) => {
      const { logger, lines, output } = createTestLogger();

      logger.error({ err: value }, 'Request failed');

      expect(lines()).toHaveLength(1);
      expect(output()).not.toContain(SECRET);
    },
  );
});
