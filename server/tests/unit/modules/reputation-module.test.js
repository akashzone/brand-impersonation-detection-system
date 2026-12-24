const { createReputationModule, scoreReputation } = require('../../../src/modules/m2-reputation');
const { fileKind, sharedFileFinding } = require('../../../src/modules/m2-reputation/file-rules');
const { createQuota } = require('../../../src/modules/m2-reputation/quota');
const { createSafeBrowsing } = require('../../../src/modules/m2-reputation/safe-browsing');
const { createVirusTotal } = require('../../../src/modules/m2-reputation/virus-total');
const { emptyTargets } = require('../../../src/modules/targets');
const { parseModuleResult } = require('../../../src/scoring/module-result');
const { createTestLogger } = require('../../helpers/test-logger');

const URL_A = 'https://a.example/x';
const HASH = 'ab'.repeat(32);
const NOT_LISTED = { status: 'NOT_LISTED' };
const CLEAN = { status: 'FOUND', malicious: 0, engines: 90 };

function memoryCache() {
  const saved = new Map();
  return {
    saved,
    get: async (key) => saved.get(key) ?? null,
    set: async (key, value) => void saved.set(key, value),
  };
}

describe('file rules', () => {
  it.each([
    ['setup.exe', 'executable'],
    ['Contract.pdf.scr', 'executable'],
    ['brief.EXE. ', 'executable'],
    ['image.iso', 'executable'],
    ['brief.docm', 'macroOffice'],
    ['MediaKit.zip', 'archive'],
    ['brief.pdf', 'document'],
    ['noextension', null],
  ])('knows what %s is', (name, kind) => {
    expect(fileKind(name)).toBe(kind);
  });

  it.each([
    ['https://www.mediafire.com/file/abc/Kit.zip/file', true],
    ['https://cdn.discordapp.com/a/setup%2Eexe', true],
    ['https://drive.google.com/file/d/abc/view', false],
    ['https://brand.example/Kit.zip', false],
    ['https://evil-dropbox.com/Kit.zip', false],
    ['https://mega.nz/%E0%A4%A.zip', true],
  ])('checks files on sharing services: %s', (url, isFound) => {
    expect(Boolean(sharedFileFinding(url))).toBe(isFound);
  });
});

describe('reputation module (proposal Table 4.3)', () => {
  async function check(targets, { listed = NOT_LISTED, record = CLEAN } = {}) {
    const module = createReputationModule({
      safeBrowsing: async (urls) => Object.fromEntries(urls.map((url) => [url, listed])),
      virusTotal: { checkUrl: async () => record, checkFile: async () => record },
    });
    const observations = await module.collect({ ...emptyTargets(), ...targets });
    return { module, observations, result: parseModuleResult(module.score(observations)) };
  }

  const flagged = (malicious) => ({ status: 'FOUND', malicious, engines: 90 });

  it.each([
    [0, 0],
    [1, 50],
    [2, 50],
    [3, 80],
    [4, 80],
    [5, 100],
    [60, 100],
  ])('gives %i VirusTotal detections %i points', async (count, points) => {
    const { result } = await check({ urls: [URL_A] }, { record: flagged(count) });

    expect(result).toMatchObject({ status: 'APPLIED', score: points });
  });

  it('gives a link on Safe Browsing 100 points', async () => {
    const listed = { status: 'LISTED', threats: ['SOCIAL_ENGINEERING'] };

    const { result } = await check({ urls: [URL_A] }, { listed });

    expect(result.score).toBe(100);
    expect(result.evidence[0].description).toContain('social engineering');
  });

  it.each([
    ['a.exe', 70],
    ['a.docm', 50],
    ['a.rar', 40],
    ['a.pdf', 0],
  ])('gives the attachment %s %i points', async (name, points) => {
    const { result } = await check({ attachmentNames: [name] });

    expect(result).toMatchObject({ status: 'APPLIED', score: points });
    expect(result.evidence.at(-1).ruleId).toBe('M2_FILE_NOT_INSPECTED');
  });

  it('takes the highest finding and not the sum', async () => {
    const targets = { urls: [URL_A], attachmentNames: ['a.exe', 'a.zip'] };

    expect((await check(targets, { record: flagged(1) })).result.score).toBe(70);
  });

  it('scores a file that the sandbox downloaded', async () => {
    const file = { sha256: HASH, name: 'Kit.exe', sourceUrl: 'https://mega.nz/x' };
    const { module, observations } = await check({ urls: [URL_A] });
    const { observations: found } = await check({ fileHashes: [file] }, { record: flagged(9) });

    expect(module.score(module.merge(observations, found)).score).toBe(100);
  });

  describe('when a service gives no answer', () => {
    it.each(['UNAVAILABLE', 'QUOTA_USED', 'NOT_CONFIGURED'])(
      'has no score if everything is %s',
      async (status) => {
        const { result } = await check(
          { urls: [URL_A] },
          { listed: { status }, record: { status } },
        );

        expect(result).toMatchObject({ status: 'UNAVAILABLE', score: null });
      },
    );

    it('is inconclusive if one service answered', async () => {
      const { result } = await check({ urls: [URL_A] }, { record: { status: 'QUOTA_USED' } });

      expect(result).toMatchObject({ status: 'INCONCLUSIVE', score: 0 });
      expect(result.evidence[0].description).toContain('not a clean result');
    });

    it('keeps the points for a dangerous attachment', async () => {
      const status = 'UNAVAILABLE';
      const { result } = await check(
        { urls: [URL_A], attachmentNames: ['a.exe'] },
        { listed: { status }, record: { status } },
      );

      expect(result).toMatchObject({ status: 'INCONCLUSIVE', score: 70 });
    });
  });

  it('is not applicable without a link or file', async () => {
    expect((await check({})).result.status).toBe('NOT_APPLICABLE');
  });

  it('gives the same result again from saved observations', async () => {
    const { result } = await check({ urls: [URL_A] }, { record: flagged(3) });

    expect(scoreReputation(structuredClone(result.observations))).toEqual(result);
  });
});

describe('Safe Browsing client', () => {
  const create = (fetch, options) =>
    createSafeBrowsing({
      apiKey: 'fake-key',
      cache: memoryCache(),
      logger: createTestLogger().logger,
      fetch,
      ...options,
    });

  it('matches answers to links, hides the key and remembers', async () => {
    const matches = [{ threatType: 'MALWARE', threat: { url: URL_A } }];
    const fetch = jest.fn(async () => ({ ok: true, json: async () => ({ matches }) }));
    const checkUrls = create(fetch);
    const urls = [URL_A, 'https://b.example/'];

    const answers = await checkUrls(urls);

    expect(answers[URL_A]).toEqual({ status: 'LISTED', threats: ['MALWARE'] });
    expect(answers[urls[1]]).toEqual(NOT_LISTED);
    expect(fetch.mock.calls[0][0]).not.toContain('fake-key');
    expect(await checkUrls(urls)).toEqual(answers);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['QUOTA_USED', async () => ({ ok: false, status: 429 })],
    ['UNAVAILABLE', async () => ({ ok: false, status: 500 })],
    ['UNAVAILABLE', async () => Promise.reject(new Error('refused'))],
  ])('answers %s and does not remember it', async (status, answer) => {
    const cache = memoryCache();

    expect((await create(answer, { cache })([URL_A]))[URL_A]).toEqual({ status });
    expect(cache.saved.size).toBe(0);
  });

  it('asks nothing without a key', async () => {
    const fetch = jest.fn();

    const answers = await create(fetch, { apiKey: undefined })([URL_A]);

    expect(answers[URL_A].status).toBe('NOT_CONFIGURED');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('VirusTotal client', () => {
  const create = (fetch, options) =>
    createVirusTotal({
      apiKey: 'fake-key',
      cache: memoryCache(),
      takeQuota: async () => true,
      logger: createTestLogger().logger,
      fetch,
      ...options,
    });
  const record = (stats) => ({
    ok: true,
    status: 200,
    json: async () => ({ data: { attributes: { last_analysis_stats: stats } } }),
  });

  it('only reads records and never submits a link', async () => {
    const fetch = jest.fn(async () => record({ malicious: 4, harmless: 60, undetected: 6 }));
    const client = create(fetch);

    expect(await client.checkUrl(URL_A)).toEqual({ status: 'FOUND', malicious: 4, engines: 70 });
    await client.checkUrl(URL_A);

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe(
      `https://www.virustotal.com/api/v3/urls/${Buffer.from(URL_A).toString('base64url')}`,
    );
    expect(options.method).toBeUndefined();
  });

  it.each([
    ['NO_RECORD', async () => ({ ok: false, status: 404 })],
    ['NO_RECORD', async () => record({ malicious: 0, harmless: 0 })],
    ['QUOTA_USED', async () => ({ ok: false, status: 429 })],
    ['UNAVAILABLE', async () => ({ ok: false, status: 401 })],
    ['UNAVAILABLE', async () => ({ ok: true, status: 200, json: async () => ({}) })],
  ])('answers %s', async (status, fetch) => {
    expect((await create(fetch).checkFile(HASH)).status).toBe(status);
  });

  it('stops before the request limit', async () => {
    const fetch = jest.fn();

    const { status } = await create(fetch, { takeQuota: async () => false }).checkUrl(URL_A);

    expect(status).toBe('QUOTA_USED');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('quota', () => {
  it.each([
    [[4, 500], true],
    [[5, 5], false],
    [[1, 501], false],
  ])('with counts %j answers %s', async ([minute, day], isAllowed) => {
    const chain = {
      incr: () => chain,
      expire: () => chain,
      exec: async () => [
        [null, minute],
        [null, 1],
        [null, day],
        [null, 1],
      ],
    };

    const take = createQuota({
      redis: { multi: () => chain },
      name: 'test',
      perMinute: 4,
      perDay: 500,
    });

    expect(await take()).toBe(isAllowed);
  });
});
