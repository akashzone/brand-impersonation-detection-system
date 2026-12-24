// Creates a moderator, or gives an existing one a new password:
//   npm run moderator:create -- <username>
const { randomBytes } = require('node:crypto');
const { loadEnvOrExit } = require('../src/config/env');
const { createDatabase } = require('../src/lib/database');
const { createModeratorService } = require('../src/services/moderators');

async function main() {
  const username = process.argv[2]?.trim().toLowerCase();
  if (!username || !/^[a-z0-9_-]{3,50}$/.test(username)) {
    console.error('Usage: npm run moderator:create -- <username>');
    console.error('The username needs 3 to 50 letters, digits, "-" or "_".');
    process.exitCode = 1;
    return;
  }

  const database = createDatabase(loadEnvOrExit().DATABASE_URL);
  // A random password is safer than one that somebody thinks of.
  const password = randomBytes(15).toString('base64url');
  try {
    await createModeratorService({ database }).setPassword(username, password);
    console.log(`Username: ${username}`);
    console.log(`Password: ${password}`);
    console.log('Save the password now. It cannot be shown again.');
  } finally {
    await database.$disconnect();
  }
}

main().catch((error) => {
  console.error('Could not create the moderator:', error.message);
  process.exitCode = 1;
});
