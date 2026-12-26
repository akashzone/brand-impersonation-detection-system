// Runs every labelled message through the real modules once and saves what they
// saw. The evaluation then works only with these frozen snapshots.
//   npm run evaluation:snapshot
const fs = require('node:fs');
const path = require('node:path');
const pino = require('pino');
const { loadEnvOrExit } = require('../src/config/env');
const { createDatabase } = require('../src/lib/database');
const { createRedis } = require('../src/lib/redis');
const { createModules } = require('../src/modules');
const { fingerprint, parseMessages } = require('./messages');
const { createRequestCounter, snapshotMessage } = require('./snapshot-message');
const { createTextOnlyClassifier } = require('./text-only-classifier');

const DATA = path.join(__dirname, '../../evaluation/data');
const MESSAGES = path.join(DATA, 'messages.jsonl');
const SNAPSHOTS = path.join(DATA, 'snapshots.jsonl');
const ATTEMPTS = 5;
const WAIT_MS = 61_000;

const readLines = (file) =>
  fs.existsSync(file)
    ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(JSON.parse)
    : [];

async function main() {
  const env = loadEnvOrExit();
  const messages = parseMessages(fs.readFileSync(MESSAGES, 'utf8'));
  const done = new Map(readLines(SNAPSHOTS).map((snapshot) => [snapshot.id, snapshot]));

  // Labels are fixed before any module runs (proposal 4.3.1).
  const changed = messages.filter((message) => {
    const known = done.get(message.id);
    return known && (known.fingerprint !== fingerprint(message) || known.label !== message.label);
  });
  if (changed.length > 0) {
    throw new Error(
      `These messages or labels changed after their analysis: ${changed.map(({ id }) => id).join(', ')}`,
    );
  }

  const missing = ['GEMINI_API_KEY', 'SAFE_BROWSING_API_KEY', 'VIRUSTOTAL_API_KEY'].filter(
    (name) => !env[name],
  );
  if (missing.length > 0 && !process.argv.includes('--allow-missing-keys')) {
    throw new Error(
      `Not set: ${missing.join(', ')}. The snapshots can't be repeated later with the same results, so set them first, or add --allow-missing-keys.`,
    );
  }

  const logger = pino({ level: 'warn' });
  const counter = createRequestCounter(globalThis.fetch);
  globalThis.fetch = counter.fetch;
  const database = createDatabase(env.DATABASE_URL);
  const redis = createRedis(env.REDIS_URL, logger, { enableOfflineQueue: true });

  try {
    const modules = createModules({ env, logger, database, redis });
    const classify = createTextOnlyClassifier({
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL,
    });
    const open = messages.filter(({ id, label }) => label !== 'EXCLUDED' && !done.has(id));

    // One at a time, so that requests and durations belong to one message.
    for (const [index, message] of open.entries()) {
      const snapshot = await snapshotMessage({
        message,
        modules,
        classify,
        counter,
        logger,
        attempts: ATTEMPTS,
        wait: () => new Promise((resolve) => setTimeout(resolve, WAIT_MS)),
      });
      if (!snapshot) {
        console.log(
          "Gemini doesn't answer, or VirusTotal's daily limit is reached. Try again later.",
        );
        return;
      }
      fs.appendFileSync(SNAPSHOTS, `${JSON.stringify(snapshot)}\n`);
      console.log(`${index + 1} of ${open.length}: ${message.id}`);
    }
    console.log('Every message has a snapshot. Next: npm run evaluation:export');
  } finally {
    redis.disconnect();
    await database.$disconnect();
  }
}

main().catch((error) => {
  console.error('Could not create the snapshots:', error.message);
  process.exitCode = 1;
});
