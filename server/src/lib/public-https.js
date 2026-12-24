const dns = require('node:dns');
const https = require('node:https');
const { isIP } = require('node:net');
const { isPublicAddress } = require('../../../shared/public-address');

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;

// Looks up a name and refuses it if any answer is a private address. The
// connection uses exactly the addresses checked here, so the name can't change
// its answer between the check and the connection (DNS rebinding).
function publicLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error);
    if (addresses.length === 0 || !addresses.every(({ address }) => isPublicAddress(address))) {
      return callback(new Error('The name leads to an address that is not public'));
    }
    if (options.all) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
}

function checkUrl(value, base) {
  const url = new URL(value, base);
  if (url.protocol !== 'https:' || url.username || (url.port && url.port !== '443')) {
    throw new Error('Only ordinary HTTPS addresses are allowed');
  }
  // Node skips the lookup when the host is already an IP address.
  if (isIP(url.hostname.replace(/^\[|\]$/g, ''))) throw new Error('IP addresses are not allowed');
  return url;
}

function requestOnce(url, { accept, signal, request, lookup }) {
  return new Promise((resolve, reject) => {
    const req = request(url, { headers: { Accept: accept }, lookup, signal }, (res) => {
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) req.destroy(new Error('The answer is too large'));
        else chunks.push(chunk);
      });
      res.on('error', reject);
      res.on('end', () =>
        resolve({
          status: res.statusCode,
          location: res.headers.location,
          body: Buffer.concat(chunks).toString('utf8'),
        }),
      );
    });
    req.on('error', reject);
    req.end();
  });
}

// Fetches JSON from a server whose address came from outside, such as an RDAP
// server. Every redirect is checked like the first address.
async function getPublicJson(
  address,
  { accept = 'application/json', signal, request = https.request, lookup = publicLookup } = {},
) {
  let url = checkUrl(address);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const { status, location, body } = await requestOnce(url, { accept, signal, request, lookup });
    if (status >= 300 && status < 400 && location) url = checkUrl(location, url);
    else return { status, json: status === 200 ? JSON.parse(body) : null };
  }
  throw new Error('Too many redirects');
}

module.exports = { getPublicJson, publicLookup };
