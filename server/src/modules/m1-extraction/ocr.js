const path = require('node:path');
const sharp = require('sharp');
const { createWorker } = require('tesseract.js');

// A small file can describe a gigantic image, so limit pixels and not only bytes.
const MAX_PIXELS = 30_000_000;
const MAX_WIDTH = 2_400;

// The language file comes from npm, so nothing is downloaded while running.
const LANGUAGE_DIR = path.join(
  path.dirname(require.resolve('@tesseract.js-data/eng/package.json')),
  '4.0.0_best_int',
);

// Draws the picture again as a plain PNG. This removes metadata, such as the
// place where it was taken, and anything hidden behind the image data.
async function cleanImage(image) {
  return sharp(image, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
    .rotate()
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .grayscale()
    .png()
    .toBuffer();
}

async function readScreenshot(image, { signal } = {}) {
  const cleaned = await cleanImage(image);
  const worker = await createWorker('eng', 1, {
    langPath: LANGUAGE_DIR,
    cacheMethod: 'none',
    errorHandler: () => {},
  });
  const stop = () => worker.terminate();
  signal?.addEventListener('abort', stop, { once: true });

  try {
    const { data } = await worker.recognize(cleaned);
    return { text: data.text.trim(), confidence: Math.round(data.confidence) };
  } finally {
    signal?.removeEventListener('abort', stop);
    await worker.terminate();
  }
}

module.exports = { cleanImage, readScreenshot };
