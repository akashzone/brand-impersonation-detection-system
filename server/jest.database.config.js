module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/database/**/*.test.js'],
  // Prepares a separate test database, so your own data is never touched.
  globalSetup: '<rootDir>/tests/helpers/database-setup.js',
};
