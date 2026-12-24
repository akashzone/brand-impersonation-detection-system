const http = require('node:http');
const net = require('node:net');
const { BlockedError } = require('./destination');

const MAX_BYTES = 60 * 1024 * 1024;
const IDLE_MS = 20_000;
const MAX_CONNECTIONS = 300;

// These headers are meant for the proxy and not for the website.
const HOP_HEADERS = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
];

function withoutHopHeaders(headers) {
  return Object.fromEntries(
    Object.entries(headers).filter(([name]) => !HOP_HEADERS.includes(name.toLowerCase())),
  );
}

// Ends a connection that sends too much, so a page can't fill the sandbox.
function limitBytes(source, close) {
  let received = 0;
  source.on('data', (chunk) => {
    received += chunk.length;
    if (received > MAX_BYTES) close();
  });
}

// An HTTP proxy that checks every destination. Each redirect is a new request
// of the browser, so it is checked as well.
function createProxy({ findAddress, log = () => {} }) {
  function explain(error, host) {
    const isBlocked = error instanceof BlockedError;
    if (isBlocked) log(`blocked ${host}: ${error.message}`);
    return isBlocked
      ? { status: 403, headers: { 'X-Blocked-By-Sandbox': '1' } }
      : { status: 502, headers: {} };
  }

  const server = http.createServer(async (req, res) => {
    const refuse = (error, host) => {
      if (res.headersSent) return res.destroy();
      const { status, headers } = explain(error, host);
      return res.writeHead(status, headers).end();
    };

    // An ordinary web request to the proxy itself has no full address.
    if (!URL.canParse(req.url) || new URL(req.url).protocol !== 'http:') {
      res.writeHead(400).end();
      return;
    }
    const url = new URL(req.url);
    const port = Number(url.port || 80);

    let address;
    try {
      address = await findAddress(url.hostname, port);
    } catch (error) {
      refuse(error, url.hostname);
      return;
    }

    const upstream = http.request(
      {
        host: address,
        port,
        method: req.method,
        path: url.pathname + url.search,
        headers: { ...withoutHopHeaders(req.headers), host: url.host },
        agent: false,
        timeout: IDLE_MS,
      },
      (answer) => {
        limitBytes(answer, () => {
          upstream.destroy();
          res.destroy();
        });
        res.writeHead(answer.statusCode, withoutHopHeaders(answer.headers));
        answer.on('error', () => res.destroy());
        answer.pipe(res);
      },
    );
    upstream.on('timeout', () => upstream.destroy(new Error('timeout')));
    upstream.on('error', (error) => refuse(error, url.hostname));
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
  });

  // HTTPS and WebSockets: the browser asks for a tunnel to a host.
  server.on('connect', async (req, client, head) => {
    client.on('error', () => client.destroy());
    const target = `http://${req.url}`;
    if (!URL.canParse(target)) {
      client.end('HTTP/1.1 400 Bad Request\r\n\r\n');
      return;
    }
    const { hostname } = new URL(target);
    const port = Number(/:(\d+)$/.exec(req.url)?.[1]);

    let address;
    try {
      address = await findAddress(hostname, port);
    } catch (error) {
      client.end(`HTTP/1.1 ${explain(error, hostname).status} Refused\r\n\r\n`);
      return;
    }

    const upstream = net.connect({ host: address, port });
    const close = () => {
      upstream.destroy();
      client.destroy();
    };
    upstream.once('connect', () => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length > 0) upstream.write(head);
      client.pipe(upstream).pipe(client);
    });
    limitBytes(upstream, close);
    for (const socket of [upstream, client]) {
      socket.setTimeout(IDLE_MS, close);
      socket.on('error', close);
      socket.on('close', close);
    }
  });

  server.maxConnections = MAX_CONNECTIONS;
  return server;
}

module.exports = { createProxy };
