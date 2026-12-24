const { existsSync } = require('node:fs');
const path = require('node:path');

// Jest doesn't read .env by itself. Variables that are already set win.
const envFile = path.join(__dirname, '.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/database/**/*.test.js'],
};
