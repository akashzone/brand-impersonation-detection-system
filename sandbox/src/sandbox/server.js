const http = require('node:http');
const { openPage } = require('./open-page');

const PORT = 3000;
const MAX_REQUEST_BYTES = 20 * 1024;
const MAX_URLS = 3;
const JOB_MS = 100_000;
// Docker waits longer and longer before it restarts a program that ends
// quickly. Above ten seconds it starts again at once.
const MIN_UPTIME_MS = 11_000;

let isBusy = false;

async function readJson(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > MAX_REQUEST_BYTES) throw new Error('too large');
  }
  return JSON.parse(body);
}

function areValid(urls) {
  return (
    Array.isArray(urls) &&
    urls.length >= 1 &&
    urls.length <= MAX_URLS &&
    urls.every(
      (url) =>
        typeof url === 'string' &&
        URL.canParse(url) &&
        ['http:', 'https:'].includes(new URL(url).protocol),
    )
  );
}

// Ends the program. Docker then starts the container again with empty
// temporary storage, so nothing of this job is left for the next one.
function startAgain() {
  setTimeout(() => process.exit(0), Math.max(0, MIN_UPTIME_MS - process.uptime() * 1000));
}

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', Connection: 'close' });
  res.end(JSON.stringify(body));
}

http
  .createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/health') return reply(res, 200, { status: 'up' });
    if (req.method !== 'POST' || req.url !== '/open') return reply(res, 404, {});
    // A page that finds this server must not be able to use it.
    if (req.headers.origin || req.headers['content-type'] !== 'application/json') {
      return reply(res, 403, {});
    }

    let urls;
    try {
      ({ urls } = await readJson(req));
    } catch {
      return reply(res, 400, {});
    }
    if (!areValid(urls)) return reply(res, 400, {});
    if (isBusy) return reply(res, 503, {});

    isBusy = true;
    setTimeout(() => process.exit(1), JOB_MS);
    try {
      const pages = [];
      for (const url of urls) pages.push(await openPage(url));
      reply(res, 200, { pages });
    } catch (error) {
      console.error(error.message);
      reply(res, 500, {});
    }
    res.on('close', startAgain);
    return undefined;
  })
  .listen(PORT);
