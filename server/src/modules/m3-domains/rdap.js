const { getPublicJson } = require('../../lib/public-https');

const SERVER_LIST = 'https://data.iana.org/rdap/dns.json';
const DAY_SECONDS = 24 * 60 * 60;
const HOUR_SECONDS = 60 * 60;

// Finds out when a domain was registered. RDAP is the successor of WHOIS.
// Returns { registeredAt, reason }, where one of the two is null.
function createRdapClient({ cache, logger, getJson = getPublicJson }) {
  const unknown = (reason) => ({ registeredAt: null, reason });

  // IANA publishes which server is responsible for which top-level domain.
  async function findServer(domain, signal) {
    let servers = await cache.get('rdap:servers');
    if (!servers) {
      const { status, json } = await getJson(SERVER_LIST, { signal });
      if (status !== 200) throw new Error(`IANA answered with status ${status}`);
      servers = Object.fromEntries(
        json.services.flatMap(([suffixes, urls]) => {
          const url = urls.find((value) => value.startsWith('https://'));
          return url ? suffixes.map((suffix) => [suffix.toLowerCase(), url]) : [];
        }),
      );
      await cache.set('rdap:servers', servers, DAY_SECONDS);
    }
    const labels = domain.split('.');
    const suffix = labels.map((_, i) => labels.slice(i + 1).join('.')).find((s) => servers[s]);
    return suffix ? servers[suffix] : null;
  }

  async function lookUp(domain, signal) {
    const server = await findServer(domain, signal);
    if (!server) return unknown('NO_SERVER');

    const { status, json } = await getJson(
      new URL(`domain/${encodeURIComponent(domain)}`, server.endsWith('/') ? server : `${server}/`)
        .href,
      { accept: 'application/rdap+json', signal },
    );
    if (status === 404) return unknown('NOT_FOUND');
    if (status !== 200) throw new Error(`RDAP answered with status ${status}`);

    const event = Array.isArray(json?.events)
      ? json.events.find(({ eventAction }) => eventAction === 'registration')
      : null;
    const time = Date.parse(event?.eventDate);
    if (Number.isNaN(time)) return unknown('NO_DATE');
    return { registeredAt: new Date(time).toISOString(), reason: null };
  }

  return async function getRegistration(domain, { signal } = {}) {
    const key = `rdap:domain:${domain}`;
    const known = await cache.get(key);
    if (known) return known;

    try {
      // Some registries drop a connection now and then, so try twice.
      const result = await lookUp(domain, signal).catch((error) => {
        if (signal?.aborted) throw error;
        return lookUp(domain, signal);
      });
      // A domain that doesn't exist yet may be registered soon.
      await cache.set(key, result, result.registeredAt ? DAY_SECONDS : HOUR_SECONDS);
      return result;
    } catch (error) {
      logger.warn({ err: error }, 'RDAP lookup failed');
      return unknown('FAILED');
    }
  };
}

module.exports = { createRdapClient };
