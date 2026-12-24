const { createCache } = require('../lib/cache');
const { createGeminiExtractor } = require('./m1-extraction/gemini');
const { createTextModule } = require('./m1-extraction');
const { readScreenshot } = require('./m1-extraction/ocr');
const { createDomainModule } = require('./m3-domains');
const { createRdapClient } = require('./m3-domains/rdap');
const { placeholderCommunity, placeholderModule } = require('./placeholder');

const NOT_BUILT = 'This check is not available in this version.';

function createModules({ env, logger, redis }) {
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
    m2: placeholderModule('M2', NOT_BUILT),
    m3: createDomainModule({ getRegistration: createRdapClient({ cache, logger }) }),
    m4: placeholderModule('M4', NOT_BUILT),
    m5: placeholderCommunity(),
  };
}

module.exports = { createModules };
