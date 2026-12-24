const { checkHealth } = require('../../../src/services/health');
const { createFakeServices } = require('../../helpers/fake-services');
const { createTestLogger } = require('../../helpers/test-logger');

const never = () => new Promise(() => {});

describe('checkHealth', () => {
  let services;
  let log;

  beforeEach(() => {
    services = createFakeServices();
    log = createTestLogger();
  });

  function check() {
    return checkHealth({ ...services, logger: log.logger, timeoutMs: 50 });
  }

  it('is healthy when both services answer', async () => {
    await expect(check()).resolves.toEqual({
      healthy: true,
      services: { database: 'up', redis: 'up' },
    });
    expect(log.lines()).toEqual([]);
  });

  it('is unhealthy when only the database fails', async () => {
    services.database.$queryRaw.mockRejectedValue(new Error('refused'));

    await expect(check()).resolves.toEqual({
      healthy: false,
      services: { database: 'down', redis: 'up' },
    });
    expect(log.lines()).toEqual([
      expect.objectContaining({
        level: 'warn',
        service: 'database',
        err: expect.objectContaining({ message: 'refused' }),
      }),
    ]);
  });

  it('is unhealthy when only Redis fails', async () => {
    services.redis.ping.mockRejectedValue(new Error('refused'));

    await expect(check()).resolves.toEqual({
      healthy: false,
      services: { database: 'up', redis: 'down' },
    });
  });

  it('counts a service that never answers as down', async () => {
    services.database.$queryRaw.mockImplementation(never);
    services.redis.ping.mockImplementation(never);

    await expect(check()).resolves.toEqual({
      healthy: false,
      services: { database: 'down', redis: 'down' },
    });
  });
});
