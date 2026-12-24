const { createCache } = require('../lib/cache');
const { createGeminiExtractor } = require('./m1-extraction/gemini');
const { createTextModule } = require('./m1-extraction');
const { readScreenshot } = require('./m1-extraction/ocr');
const { createReputationModule } = require('./m2-reputation');
const { createQuota } = require('./m2-reputation/quota');
const { createSafeBrowsing } = require('./m2-reputation/safe-browsing');
const { createVirusTotal } = require('./m2-reputation/virus-total');
const { createDomainModule } = require('./m3-domains');
const { createRdapClient } = require('./m3-domains/rdap');
const { createCommunityModule } = require('./m5-community');
const { createSandboxModule } = require('./m4-sandbox');
const { createSandboxClient } = require('./m4-sandbox/client');
const { cleanScreenshot } = require('./m4-sandbox/screenshot');

function createModules({ env, logger, database, redis }) {
  const cache = createCache(redis, logger);

  return {
    m1: createTextModule({
      extractWithLlm: createGeminiExtractor({
        apiKey: env.GEMINI_API_KEY,
        model: env.GEMINI_MODEL,
      }),
      readScreenshot,
      logger,
    }),
    m2: createReputationModule({
      safeBrowsing: createSafeBrowsing({ apiKey: env.SAFE_BROWSING_API_KEY, cache, logger }),
      virusTotal: createVirusTotal({
        apiKey: env.VIRUSTOTAL_API_KEY,
        cache,
        logger,
        takeQuota: createQuota({ redis, name: 'virustotal', perMinute: 4, perDay: 500 }),
      }),
    }),
    m3: createDomainModule({ getRegistration: createRdapClient({ cache, logger }) }),
    m4: createSandboxModule({
      openPages: createSandboxClient({ url: env.SANDBOX_URL }),
      cleanScreenshot,
      logger,
    }),
    m5: createCommunityModule({ database }),
  };
}

module.exports = { createModules };
