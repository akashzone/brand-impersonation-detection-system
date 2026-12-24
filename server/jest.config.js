module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  // These need PostgreSQL and Redis and run separately, with "npm run test:db".
  testPathIgnorePatterns: ['/node_modules/', '/tests/database/'],
};
