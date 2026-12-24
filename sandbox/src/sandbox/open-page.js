const { createHash } = require('node:crypto');
const { createReadStream } = require('node:fs');
const { rm, stat } = require('node:fs/promises');
const { chromium, devices } = require('playwright');
const { readFrame } = require('./look-at-page');

const LOAD_MS = 15_000;
const SETTLE_MS = 3_000;
const READ_MS = 5_000;
const DOWNLOAD_MS = 10_000;
const MAX_HOPS = 20;
const MAX_DOWNLOADS = 3;
const MAX_FRAMES = 10;

// The same page is opened as a computer and as a phone. Scam pages often show
// their real content only to one of them.
const VISITORS = {
  computer: {
    viewport: { width: 1280, height: 800 },
    userAgent: devices['Desktop Chrome'].userAgent,
  },
  phone: devices['Pixel 7'],
};

const within = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((_resolve, reject) => {
      setTimeout(() => reject(new Error('too slow')), ms).unref();
    }),
  ]);

// The first bytes show what a file is, whatever its name says.
function kindOf(firstBytes) {
  const hex = firstBytes.toString('hex');
  if (/^(?:4d5a|7f454c46|cafebabe|cffaedfe|cefaedfe|2321)/.test(hex)) return 'executable';
  if (/^(?:504b0304|526172211a07|377abcaf271c|1f8b|425a68|fd377a585a)/.test(hex)) return 'archive';
  return null;
}

// Calculates the hash of a downloaded file and deletes it. The file is never
// opened, unpacked or run, and only these facts leave the container.
async function inspectDownload(download) {
  const path = await within(download.path(), DOWNLOAD_MS);
  try {
    const hash = createHash('sha256');
    let firstBytes = null;
    for await (const chunk of createReadStream(path)) {
      firstBytes ??= chunk.subarray(0, 8);
      hash.update(chunk);
    }
    return {
      name: download.suggestedFilename().slice(0, 200),
      url: download.url().slice(0, 2048),
      sha256: hash.digest('hex'),
      size: (await stat(path)).size,
      kind: kindOf(firstBytes ?? Buffer.alloc(0)),
    };
  } finally {
    await rm(path, { force: true });
  }
}

async function readPage(page) {
  const frames = page.frames().slice(0, MAX_FRAMES);
  const results = await Promise.all(
    frames.map((frame) => within(frame.evaluate(readFrame), READ_MS).catch(() => null)),
  );
  const [main, ...inner] = results;
  if (!main) return null;
  // A login form is often inside a frame.
  const all = [main, ...inner.filter(Boolean)];
  return {
    ...main,
    hasPasswordField: all.some((frame) => frame.hasPasswordField),
    hasOtpField: all.some((frame) => frame.hasOtpField),
    hasChallenge: all.some((frame) => frame.hasChallenge),
  };
}

async function visit(browser, url, visitor, withScreenshot) {
  const context = await browser.newContext({
    ...VISITORS[visitor],
    acceptDownloads: true,
    permissions: [],
    serviceWorkers: 'block',
    locale: 'en-IN',
    // Scam pages with broken certificates are still worth looking at.
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();
  const addresses = [];
  const downloads = [];
  let status = null;
  let isBlocked = false;

  context.on('page', (popup) => {
    if (popup !== page) popup.close().catch(() => {});
  });
  page.on('dialog', (dialog) => dialog.dismiss().catch(() => {}));
  page.on('download', (download) => downloads.push(download));
  // Every hop is a request of its own, also when a script starts it.
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      if (addresses.length < MAX_HOPS && request.url() !== addresses.at(-1)) {
        addresses.push(request.url().slice(0, 2048));
      }
    }
  });
  page.on('response', (response) => {
    if (response.request().isNavigationRequest() && response.frame() === page.mainFrame()) {
      status = response.status();
      isBlocked = response.headers()['x-blocked-by-sandbox'] === '1';
    }
  });

  let isLoaded = true;
  try {
    await page.goto(url, { timeout: LOAD_MS, waitUntil: 'load' });
  } catch {
    // A slow page may still show something, and a download is no page at all.
    isLoaded = false;
  }
  // Time for redirects and downloads that a script starts.
  await page.waitForTimeout(SETTLE_MS).catch(() => {});

  const files = [];
  for (const download of downloads.slice(0, MAX_DOWNLOADS)) {
    files.push(
      await inspectDownload(download).catch(() => ({
        name: download.suggestedFilename().slice(0, 200),
        url: download.url().slice(0, 2048),
        sha256: null,
        size: null,
        kind: null,
      })),
    );
  }

  const finalUrl = page.url();
  // Chromium shows a page of its own when a site can't be reached.
  const hasPage = /^https?:/.test(finalUrl) && status !== null && !isBlocked;
  const content = hasPage ? await readPage(page) : null;
  const screenshot =
    withScreenshot && content
      ? await page
          .screenshot({ type: 'jpeg', quality: 60, timeout: READ_MS, animations: 'disabled' })
          .catch(() => null)
      : null;
  await within(context.close(), READ_MS).catch(() => {});

  return {
    outcome: isBlocked
      ? 'BLOCKED'
      : content
        ? 'LOADED'
        : files.length > 0 || downloads.length > 0
          ? 'DOWNLOAD'
          : 'UNREACHABLE',
    isLoaded,
    status,
    addresses,
    finalUrl: content ? finalUrl.slice(0, 2048) : null,
    content,
    downloads: files,
    screenshot: screenshot?.toString('base64') ?? null,
  };
}

// Opens one link in a new browser, once for each kind of visitor.
async function openPage(url) {
  const browser = await chromium.launch({
    chromiumSandbox: true,
    // Without "<-loopback>", Chromium would open localhost without the proxy.
    proxy: { server: process.env.PROXY, bypass: '<-loopback>' },
    args: [
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
      '--disable-quic',
      '--disable-background-networking',
    ],
  });
  try {
    const [computer, phone] = await Promise.all([
      visit(browser, url, 'computer', true),
      visit(browser, url, 'phone', false),
    ]);
    return { url, computer, phone };
  } finally {
    await within(browser.close(), READ_MS).catch(() => {});
  }
}

module.exports = { openPage };
