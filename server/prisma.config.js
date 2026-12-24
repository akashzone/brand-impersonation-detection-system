// Settings for the Prisma command-line tool. The API doesn't use this file.
const { existsSync } = require('node:fs');
const path = require('node:path');
const { defineConfig } = require('prisma/config');

// Prisma doesn't read .env by itself. Variables that are already set win.
const envFile = path.join(__dirname, '.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

module.exports = defineConfig({
  schema: 'prisma/schema.prisma',
  // Not needed for "prisma generate", so it may be missing here.
  datasource: { url: process.env.DATABASE_URL },
});
