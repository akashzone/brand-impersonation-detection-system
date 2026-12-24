const API = 'https://www.virustotal.com/api/v3';
const DAY_SECONDS = 24 * 60 * 60;
const HOUR_SECONDS = 60 * 60;

// Looks up links and file hashes in VirusTotal. It only reads existing
// records. We never submit anything for scanning, because others could then
// see the link, which may contain personal details.
function createVirusTotal({ apiKey, cache, takeQuota, logger, fetch = globalThis.fetch }) {
  async function ask(path, signal) {
    if (!(await takeQuota())) return { status: 'QUOTA_USED' };

    const response = await fetch(`${API}/${path}`, {
      headers: { 'x-apikey': apiKey },
      redirect: 'error',
      signal,
    });
    if (response.status === 404) return { status: 'NO_RECORD' };
    if (response.status === 429) return { status: 'QUOTA_USED' };
    if (!response.ok) throw new Error(`VirusTotal answered with status ${response.status}`);

    const stats = (await response.json()).data?.attributes?.last_analysis_stats;
    if (!Number.isInteger(stats?.malicious)) throw new Error('VirusTotal sent no statistics');
    const engines = Object.values(stats).reduce((sum, count) => sum + (Number(count) || 0), 0);
    // A record without any finished scan says nothing.
    return engines === 0
      ? { status: 'NO_RECORD' }
      : { status: 'FOUND', malicious: stats.malicious, engines };
  }

  async function lookUp(path, signal) {
    if (!apiKey) return { status: 'NOT_CONFIGURED' };
    const saved = await cache.get(`virustotal:${path}`);
    if (saved) return saved;

    try {
      const answer = await ask(path, signal);
      if (answer.status !== 'QUOTA_USED') {
        await cache.set(
          `virustotal:${path}`,
          answer,
          answer.status === 'FOUND' ? DAY_SECONDS : HOUR_SECONDS,
        );
      }
      return answer;
    } catch (error) {
      logger.warn({ err: error }, 'VirusTotal lookup failed');
      return { status: 'UNAVAILABLE' };
    }
  }

  return {
    checkUrl: (url, { signal } = {}) =>
      lookUp(`urls/${Buffer.from(url).toString('base64url')}`, signal),
    checkFile: (sha256, { signal } = {}) => lookUp(`files/${sha256}`, signal),
  };
}

module.exports = { createVirusTotal };
