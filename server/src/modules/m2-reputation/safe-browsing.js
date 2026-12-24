const API = 'https://safebrowsing.googleapis.com/v4/threatMatches:find';
const CACHE_SECONDS = 30 * 60;
const THREAT_TYPES = [
  'MALWARE',
  'SOCIAL_ENGINEERING',
  'UNWANTED_SOFTWARE',
  'POTENTIALLY_HARMFUL_APPLICATION',
];

// Asks Google whether links are on one of its lists of dangerous sites.
// Returns { [url]: { status, threats? } }. The status is LISTED, NOT_LISTED,
// or a reason why the check wasn't done.
function createSafeBrowsing({ apiKey, cache, logger, fetch = globalThis.fetch }) {
  const forAll = (urls, answer) => Object.fromEntries(urls.map((url) => [url, answer]));

  async function ask(urls, signal) {
    const response = await fetch(API, {
      method: 'POST',
      // The key goes in a header, because addresses end up in logs.
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey },
      body: JSON.stringify({
        client: { clientId: 'brand-impersonation-detection', clientVersion: '1.0' },
        threatInfo: {
          threatTypes: THREAT_TYPES,
          platformTypes: ['ANY_PLATFORM'],
          threatEntryTypes: ['URL'],
          threatEntries: urls.map((url) => ({ url })),
        },
      }),
      redirect: 'error',
      signal,
    });
    if (response.status === 429) return forAll(urls, { status: 'QUOTA_USED' });
    if (!response.ok) throw new Error(`Safe Browsing answered with status ${response.status}`);

    const { matches = [] } = await response.json();
    return Object.fromEntries(
      urls.map((url) => {
        const threats = matches
          .filter(({ threat }) => threat?.url === url)
          .map(({ threatType }) => threatType);
        return [
          url,
          threats.length > 0
            ? { status: 'LISTED', threats: [...new Set(threats)] }
            : { status: 'NOT_LISTED' },
        ];
      }),
    );
  }

  return async function checkUrls(urls, { signal } = {}) {
    if (urls.length === 0) return {};
    if (!apiKey) return forAll(urls, { status: 'NOT_CONFIGURED' });

    const known = {};
    for (const url of urls) {
      const saved = await cache.get(`safe-browsing:${url}`);
      if (saved) known[url] = saved;
    }
    const missing = urls.filter((url) => !known[url]);
    if (missing.length === 0) return known;

    try {
      const answers = await ask(missing, signal);
      for (const [url, answer] of Object.entries(answers)) {
        if (answer.status !== 'QUOTA_USED') {
          await cache.set(`safe-browsing:${url}`, answer, CACHE_SECONDS);
        }
      }
      return { ...known, ...answers };
    } catch (error) {
      logger.warn({ err: error }, 'Safe Browsing lookup failed');
      return { ...known, ...forAll(missing, { status: 'UNAVAILABLE' }) };
    }
  };
}

module.exports = { createSafeBrowsing };
