// Stand-ins for PostgreSQL and Redis, so most tests need neither.
function createFakeServices() {
  return {
    database: { $queryRaw: jest.fn().mockResolvedValue([]) },
    redis: { ping: jest.fn().mockResolvedValue('PONG') },
  };
}

module.exports = { createFakeServices };
