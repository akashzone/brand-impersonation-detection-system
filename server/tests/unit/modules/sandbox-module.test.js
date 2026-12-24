const sharp = require('sharp');
const { createSandboxModule, scoreSandbox } = require('../../../src/modules/m4-sandbox');
const { createSandboxClient } = require('../../../src/modules/m4-sandbox/client');
const { cleanScreenshot } = require('../../../src/modules/m4-sandbox/screenshot');
const { emptyTargets } = require('../../../src/modules/targets');
const { parseModuleResult } = require('../../../src/scoring/module-result');
const { createTestLogger } = require('../../helpers/test-logger');

const URL_A = 'https://some-shop.xyz/';
const HASH = 'ab'.repeat(32);

const content = (changes) => ({
  title: 'A shop',
  siteName: '',
  logos: [],
  headings: [],
  hasPasswordField: false,
  hasOtpField: false,
  hasChallenge: false,
  textLength: 500,
  imageCount: 3,
  ...changes,
});
const visit = ({ content: contentChanges, ...changes } = {}) => ({
  outcome: 'LOADED',
  status: 200,
  addresses: [URL_A],
  finalUrl: URL_A,
  downloads: [],
  screenshot: null,
  ...changes,
  content: contentChanges === null ? null : content(contentChanges),
});
// The same page for both visitors, unless the phone sees something else.
const page = (computer, phone = computer) => ({
  url: URL_A,
  computer: visit(computer),
  phone: visit(phone),
});
const download = (name, kind = null) => ({ name, url: URL_A, sha256: HASH, size: 9, kind });
const GONE = { outcome: 'UNREACHABLE', status: null, finalUrl: null, content: null };

async function check(pages, { urls = pages.map(() => URL_A), openPages } = {}) {
  const module = createSandboxModule({
    openPages: openPages ?? (async () => pages),
    cleanScreenshot: async (image) => image,
    logger: createTestLogger().logger,
  });
  const found = await module.collect({ ...emptyTargets(), urls });
  return { module, found, result: parseModuleResult(module.score(found)) };
}

describe('sandbox module (proposal Table 4.5)', () => {
  const NIKE = { content: { title: 'Nike Partner Portal' } };

  it.each([
    ['an ordinary page', page(), 0, 'APPLIED'],
    ['a password field', page({ content: { hasPasswordField: true } }), 40, 'APPLIED'],
    ['a field for a one-time code', page({ content: { hasOtpField: true } }), 40, 'APPLIED'],
    [
      'a login page of a real brand',
      page({
        finalUrl: 'https://www.nike.com/login',
        addresses: ['https://www.nike.com/login'],
        content: { title: 'Nike', hasPasswordField: true },
      }),
      0,
      'APPLIED',
    ],
    ['a brand on another domain', page(NIKE), 30, 'APPLIED'],
    ['a download', page({ downloads: [download('a.zip')] }), 40, 'APPLIED'],
    [
      'only a download',
      page({ outcome: 'DOWNLOAD', finalUrl: null, content: null, downloads: [download('a.zip')] }),
      40,
      'APPLIED',
    ],
    ['another domain', page({ addresses: [URL_A, 'https://b.com/'] }), 10, 'APPLIED'],
    [
      'another part of the same domain',
      page({ addresses: [URL_A, 'https://m.some-shop.xyz/'] }),
      0,
      'APPLIED',
    ],
    [
      'three redirects on one domain',
      page({ addresses: ['1', '2', '3', '4'].map((path) => URL_A + path) }),
      10,
      'APPLIED',
    ],
    ['a human check', page({ content: { hasChallenge: true } }), 15, 'INCONCLUSIVE'],
    ['a refusal', page({ status: 403 }), 15, 'INCONCLUSIVE'],
    ['an empty page', page({ content: { textLength: 0, imageCount: 0 } }), 15, 'INCONCLUSIVE'],
    [
      'a login form for phones only',
      page({}, { content: { hasPasswordField: true } }),
      55,
      'INCONCLUSIVE',
    ],
    ['a page that is gone', page(GONE), 0, 'INCONCLUSIVE'],
  ])('scores %s', async (_name, opened, points, status) => {
    expect((await check([opened])).result).toMatchObject({ score: points, status });
  });

  it('adds findings up to 100', async () => {
    const opened = page({
      addresses: [URL_A, 'https://b.com/', 'https://c.com/', URL_A],
      content: { title: 'Nike', hasPasswordField: true },
      downloads: [download('a.exe')],
    });

    expect((await check([opened])).result.score).toBe(100); // 40 + 30 + 40 + 10 + 10
  });

  it('uses the most suspicious page and does not add pages up', async () => {
    const { result } = await check([page(NIKE), page({ content: { hasPasswordField: true } })]);

    expect(result.score).toBe(40);
  });

  it('opens at most three links, unknown domains first, and says so', async () => {
    const openPages = jest.fn(async (urls) => urls.map(() => page()));
    const urls = ['https://nike.com/', 'https://a.xyz/', 'https://b.xyz/', 'https://c.xyz/'];

    const { result } = await check([], { urls, openPages });

    expect(openPages.mock.calls[0][0]).toEqual(urls.slice(1));
    expect(result.status).toBe('INCONCLUSIVE');
    expect(result.evidence.at(-1).ruleId).toBe('M4_LINKS_NOT_OPENED');
  });

  it('passes final addresses and hashes on, and pictures separately', async () => {
    const screenshot = Buffer.from('picture').toString('base64');
    const { found, result } = await check([
      page({
        finalUrl: 'https://b.com/',
        screenshot,
        downloads: [download('a.pdf', 'executable')],
      }),
    ]);

    expect(found.discovered.urls).toEqual(['https://b.com/']);
    expect(found.discovered.fileHashes).toEqual([
      { sha256: HASH, name: 'a.pdf', kind: 'executable', sourceUrl: URL_A },
    ]);
    expect(found.screenshots).toEqual([{ url: 'https://b.com/', image: Buffer.from('picture') }]);
    expect(JSON.stringify(result)).not.toContain(screenshot);
  });

  it('is unavailable when the sandbox fails, and never clean', async () => {
    const openPages = async () => Promise.reject(new Error('refused'));

    expect((await check([], { urls: [URL_A], openPages })).result).toMatchObject({
      status: 'UNAVAILABLE',
      score: null,
    });
  });

  it('is not applicable without a link', async () => {
    expect((await check([], { urls: [] })).result.status).toBe('NOT_APPLICABLE');
  });

  it('gives the same result again from saved observations', async () => {
    const { result } = await check([page(NIKE)]);

    expect(scoreSandbox(structuredClone(result.observations))).toEqual(result);
  });
});

describe('sandbox client', () => {
  const answer = (body, status = 200) => new Response(JSON.stringify(body), { status });
  const client = (fetch) => createSandboxClient({ url: 'http://127.0.0.1:1', fetch, retryMs: 1 });

  it('waits while the sandbox is busy or starting again', async () => {
    const fetch = jest
      .fn()
      .mockResolvedValueOnce(answer({}, 503))
      .mockRejectedValueOnce(new Error('closed'))
      .mockResolvedValueOnce(answer({ pages: [page()] }));

    expect(await client(fetch)([URL_A])).toHaveLength(1);
  });

  it('stops at once when the containers do not run', async () => {
    const refused = Object.assign(new Error('failed'), { cause: { code: 'ECONNREFUSED' } });

    await expect(client(async () => Promise.reject(refused))([URL_A])).rejects.toThrow('failed');
  });

  it('stops waiting when it is told to', async () => {
    const signal = AbortSignal.timeout(30);

    await expect(client(async () => answer({}, 503))([URL_A], { signal })).rejects.toThrow();
  });

  it.each([
    ['another format', { pages: 'none' }],
    ['a final address that is a script', { pages: [page({ finalUrl: 'javascript:alert(1)' })] }],
    ['a wrong hash', { pages: [page({ downloads: [{ ...download('a'), sha256: '../../x' }] })] }],
  ])('refuses %s', async (_name, body) => {
    await expect(client(async () => answer(body))([URL_A])).rejects.toThrow('format');
  });

  it('refuses an answer that is far too large', async () => {
    const fetch = async () => new Response('a'.repeat(8 * 1024 * 1024 + 1));

    await expect(client(fetch)([URL_A])).rejects.toThrow('large');
  });
});

describe('cleanScreenshot', () => {
  it('keeps only the picture', async () => {
    const image = await sharp({
      create: { width: 1280, height: 800, channels: 3, background: 'red' },
    })
      .jpeg()
      .toBuffer();

    const cleaned = await cleanScreenshot(Buffer.concat([image, Buffer.from('<script>')]));

    expect(cleaned.toString('latin1')).not.toContain('<script>');
    await expect(cleanScreenshot(Buffer.from('<svg/>'))).rejects.toThrow();
  });
});
