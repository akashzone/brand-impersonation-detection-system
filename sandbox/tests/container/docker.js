const { execFileSync } = require('node:child_process');
const path = require('node:path');

const PORT = 8091;
const env = { ...process.env, SANDBOX_PORT: String(PORT) };
const FILES = ['-f', 'compose.yaml', '-f', 'compose.test.yaml'];

// Runs docker compose for a separate copy of the containers, so the tests
// never disturb the sandbox that you use.
function compose(...args) {
  return execFileSync(
    'docker',
    ['compose', '-p', 'brand-impersonation-sandbox-test', ...FILES, ...args],
    { cwd: path.join(__dirname, '..', '..'), env, encoding: 'utf8', stdio: 'pipe' },
  );
}

// Runs a command in a container and returns its exit code and output.
function run(service, ...command) {
  try {
    return { code: 0, output: compose('exec', '-T', service, ...command) };
  } catch (error) {
    return { code: error.status, output: `${error.stdout}${error.stderr}` };
  }
}

// Opens links in the sandbox. It restarts after every job, so wait for it.
async function open(...urls) {
  for (let i = 0; i < 80; i += 1) {
    const response = await fetch(`http://127.0.0.1:${PORT}/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ urls }),
    }).catch(() => null);
    if (response && response.status !== 503) return response;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('The sandbox is not reachable');
}

module.exports = { compose, open, run };
