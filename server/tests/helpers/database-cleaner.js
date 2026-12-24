// Empties every table. Refuses to run on anything but the test database.
async function emptyDatabase(database) {
  const [{ name }] = await database.$queryRaw`SELECT current_database() AS name`;
  if (!name.endsWith('_test'))
    throw new Error('Refusing to empty a database that is not for tests');

  const tables = await database.$queryRaw`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const names = tables.map(({ tablename }) => `"${tablename}"`).join(', ');
  await database.$executeRawUnsafe(`TRUNCATE ${names} CASCADE`);
}

module.exports = { emptyDatabase };
