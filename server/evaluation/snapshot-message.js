const { runPipeline } = require('../src/pipeline/run-pipeline');
const { fingerprint } = require('./messages');

// Outside services whose requests are counted, by host name.
const SERVICES = {
  'generativelanguage.googleapis.com': 'gemini',
  'safebrowsing.googleapis.com': 'safeBrowsing',
  'www.virustotal.com': 'virusTotal',
};

// Wraps fetch, so that we can report how many requests one message needs.
function createRequestCounter(fetch) {
  let counts = {};
  return {
    fetch: (address, options) => {
      const service = SERVICES[new URL(address.url ?? address).hostname];
      if (service) counts[service] = (counts[service] ?? 0) + 1;
      return fetch(address, options);
    },
    take: () => {
      const taken = counts;
      counts = {};
      return taken;
    },
  };
}

const isOutOfQuota = ({ observations: { links = [], files = [] } }) =>
  [...links, ...files].some(({ virusTotal }) => virusTotal.status === 'QUOTA_USED');

// The AI extraction is part of what is measured, so a failed one is not saved.
const isExtractionFailed = ({ observations: { llm } }) => llm === 'FAILED';

// Analyses one message and returns everything the evaluation needs, or null if
// VirusTotal's limit was reached or Gemini did not answer. Results that we already have are in the
// cache, so trying again soon costs little.
async function snapshotMessage({ message, modules, classify, counter, logger, attempts, wait }) {
  const requests = {};
  let first;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    counter.take();
    const startedAt = performance.now();
    const run = await runPipeline({
      input: { message: message.text, senderEmail: message.senderEmail },
      modules,
      logger,
    });
    // Later attempts use the cache, so only the first one shows the real time.
    first ??= { durations: run.durations, totalMs: Math.round(performance.now() - startedAt) };
    for (const [service, count] of Object.entries(counter.take())) {
      requests[service] = (requests[service] ?? 0) + count;
    }

    const resultOf = (id) => run.results.find(({ module }) => module === id);
    if (isOutOfQuota(resultOf('M2')) || isExtractionFailed(resultOf('M1'))) {
      if (attempt < attempts) await wait();
      continue;
    }

    const { community } = run.assessment;
    return {
      id: message.id,
      fingerprint: fingerprint(message),
      label: message.label,
      origin: message.origin,
      campaign: message.campaign,
      collectedAt: new Date().toISOString(),
      modules: Object.fromEntries(
        run.results.map(({ module, status, score, observations }) => [
          module,
          { status, score, observations },
        ]),
      ),
      community: { status: community.status, reports: community.reports },
      textOnlyScore: classify ? await classify(message.text) : null,
      requests,
      ...first,
    };
  }
  return null;
}

module.exports = { createRequestCounter, snapshotMessage };
