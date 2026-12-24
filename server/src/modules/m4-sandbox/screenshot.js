const sharp = require('sharp');

// Draws the picture again, so that only pixels are kept.
function cleanScreenshot(image) {
  return sharp(image, { limitInputPixels: 4_000_000 })
    .resize({ width: 1280, height: 800, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 65 })
    .toBuffer();
}

module.exports = { cleanScreenshot };
