// These tests build and start the real containers, so they need Docker.
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/container/**/*.test.js'],
  globalSetup: '<rootDir>/tests/container/setup.js',
  globalTeardown: '<rootDir>/tests/container/teardown.js',
  testTimeout: 90_000,
};
