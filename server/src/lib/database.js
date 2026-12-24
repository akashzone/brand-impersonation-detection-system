const { PrismaPg } = require('@prisma/adapter-pg');
const { PrismaClient } = require('@prisma/client');

const CONNECT_TIMEOUT_MS = 5_000;

// Creates the object we use to talk to PostgreSQL. It connects on the first
// query, not here. Call $disconnect() on it when finished.
function createDatabase(url) {
  const adapter = new PrismaPg({
    connectionString: url,
    // By default a query would wait forever if the database can't be reached.
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
  });

  // 'minimal' keeps code extracts and query values out of error messages.
  return new PrismaClient({ adapter, errorFormat: 'minimal' });
}

module.exports = { createDatabase };
