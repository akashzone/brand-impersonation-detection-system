const { createGeminiExtractor } = require('./m1-extraction/gemini');
const { createTextModule } = require('./m1-extraction');
const { readScreenshot } = require('./m1-extraction/ocr');
const { placeholderCommunity, placeholderModule } = require('./placeholder');

const NOT_BUILT = 'This check is not available in this version.';

function createModules({ env, logger }) {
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
    m3: placeholderModule('M3', NOT_BUILT),
    m4: placeholderModule('M4', NOT_BUILT),
    m5: placeholderCommunity(),
  };
}

module.exports = { createModules };
