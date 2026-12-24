const { createDatabase } = require('../../src/lib/database');

// These tests need a running PostgreSQL, so "npm test" leaves them out. They
// only read, because DATABASE_URL may point to your development database.
const { DATABASE_URL } = process.env;

describe('createDatabase', () => {
  let database;

  beforeAll(() => {
    if (!DATABASE_URL) {
      throw new Error('Set DATABASE_URL in server/.env before running the database tests');
    }
  });

  afterEach(async () => {
    await database?.$disconnect();
  });

  it('runs a query on PostgreSQL', async () => {
    database = createDatabase(DATABASE_URL);

    await expect(database.$queryRaw`SELECT 1 AS answer`).resolves.toEqual([{ answer: 1 }]);
  });

  it('sends values separately from the SQL, so they cannot change the query', async () => {
    database = createDatabase(DATABASE_URL);
    const hostile = "'; DROP TABLE reports; --";

    await expect(database.$queryRaw`SELECT ${hostile}::text AS value`).resolves.toEqual([
      { value: hostile },
    ]);
  });

  it('fails without showing the password when the login is refused', async () => {
    const url = new URL(DATABASE_URL);
    url.password = 'wrong-password-123';
    database = createDatabase(url.href);

    const error = await database.$queryRaw`SELECT 1`.catch((caught) => caught);

    expect(error).toBeInstanceOf(Error);
    expect(`${error.message} ${error.stack}`).not.toContain('wrong-password-123');
  });
});
