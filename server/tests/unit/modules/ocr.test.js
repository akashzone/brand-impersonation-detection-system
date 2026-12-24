const sharp = require('sharp');
const { cleanImage, readScreenshot } = require('../../../src/modules/m1-extraction/ocr');

function picture(text) {
  return sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="160">
      <rect width="100%" height="100%" fill="white"/>
      <text x="20" y="95" font-size="44" font-family="Arial, DejaVu Sans, sans-serif">${text}</text>
    </svg>`),
  );
}

describe('readScreenshot', () => {
  it('reads the text in a picture', async () => {
    const image = await picture('Pay a registration fee today').png().toBuffer();

    const { text, confidence } = await readScreenshot(image);

    expect(text).toMatch(/registration fee/i);
    expect(confidence).toBeGreaterThan(60);
  }, 30_000);
});

describe('cleanImage', () => {
  it('removes metadata', async () => {
    const image = await picture('x')
      .jpeg()
      .withExif({ IFD0: { Copyright: 'private-place' } })
      .toBuffer();
    expect(image.toString('latin1')).toContain('private-place');

    const cleaned = await cleanImage(image);

    expect(cleaned.toString('latin1')).not.toContain('private-place');
    expect((await sharp(cleaned).metadata()).exif).toBeUndefined();
  });

  it('refuses an image with far too many pixels', async () => {
    const huge = await sharp({
      create: { width: 8_000, height: 8_000, channels: 3, background: 'white' },
    })
      .png()
      .toBuffer();
    expect(huge.length).toBeLessThan(1024 * 1024);

    await expect(cleanImage(huge)).rejects.toThrow(/pixel/i);
  }, 20_000);

  it('refuses something that is not an image', async () => {
    await expect(cleanImage(Buffer.from('<svg'))).rejects.toThrow();
  });
});
