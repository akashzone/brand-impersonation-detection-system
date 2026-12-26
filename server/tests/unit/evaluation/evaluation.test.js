const { fingerprint, parseMessages } = require('../../../evaluation/messages');
const { changedModules, toScores } = require('../../../evaluation/scores');
const { createRequestCounter, snapshotMessage } = require('../../../evaluation/snapshot-message');
const { createTextOnlyClassifier } = require('../../../evaluation/text-only-classifier');
const { createTextModule } = require('../../../src/modules/m1-extraction');
const { createReputationModule } = require('../../../src/modules/m2-reputation');
const { createDomainModule } = require('../../../src/modules/m3-domains');
const { createSandboxModule } = require('../../../src/modules/m4-sandbox');

const MESSAGE = {
  id: 'm1',
  text: 'Pay a registration fee at https://evil.example-deals.xyz/',
  label: 'ADVANCE_FEE',
  origin: 'REAL',
};
const line = (changes) => JSON.stringify({ ...MESSAGE, ...changes });
const logger = { warn: jest.fn(), error: jest.fn(), info: jest.fn() };

describe('parseMessages', () => {
  it('reads one message per line', () => {
    expect(parseMessages(`${line()}\n\n${line({ id: 'm2' })}\r\n`)).toHaveLength(2);
  });

  it.each([
    ['broken JSON', '{"secret text', /^Line 1 is not valid JSON$/],
    ['an unknown label', line({ label: 'SCAM' }), /^Line 1 has a problem with: label$/],
    ['a missing origin', line({ origin: undefined }), /origin/],
    ['a repeated id', `${line()}\n${line()}`, /m1 is used more than once/],
  ])('refuses %s without repeating the message', (_name, text, problem) => {
    expect(() => parseMessages(text)).toThrow(problem);
  });

  it('notices a changed text or sender', () => {
    expect(fingerprint(MESSAGE)).not.toBe(fingerprint({ ...MESSAGE, text: 'Other' }));
    expect(fingerprint(MESSAGE)).not.toBe(fingerprint({ ...MESSAGE, senderEmail: 'a@b.com' }));
  });
});

describe('snapshots', () => {
  const REGISTERED = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const modulesWith = (virusTotalAnswers) => ({
    m1: createTextModule({ extractWithLlm: null, logger }),
    m2: createReputationModule({
      safeBrowsing: async (urls) =>
        Object.fromEntries(urls.map((url) => [url, { status: 'NOT_LISTED' }])),
      virusTotal: {
        checkUrl: async () => virusTotalAnswers.shift(),
        checkFile: async () => ({ status: 'NO_RECORD' }),
      },
    }),
    m3: createDomainModule({ getRegistration: async () => ({ registeredAt: REGISTERED }) }),
    m4: createSandboxModule({
      openPages: async () => Promise.reject(new Error('off')),
      cleanScreenshot: async () => null,
      logger,
    }),
    m5: {
      id: 'M5',
      timeoutMs: 1_000,
      collect: async () => ({
        status: 'APPLIED',
        matches: [{ entity: 'x', independentReports: 2 }],
      }),
      merge: (first) => first,
    },
  });
  const take = (answers, options) =>
    snapshotMessage({
      message: MESSAGE,
      modules: modulesWith(answers),
      classify: null,
      counter: createRequestCounter(async () => {}),
      logger,
      attempts: 3,
      wait: jest.fn(async () => {}),
      ...options,
    });
  const FLAGGED = { status: 'FOUND', malicious: 3, engines: 90 };

  it('can be scored again later with the same result', async () => {
    const saved = JSON.parse(JSON.stringify(await take([FLAGGED])));

    expect(changedModules(saved)).toEqual([]);
    expect(toScores(saved)).toMatchObject({
      id: 'm1',
      campaign: 'm1',
      scores: { M1: saved.modules.M1.score, M2: 80, M3: 100, M4: null },
      statuses: { M4: 'UNAVAILABLE' },
      communityReports: 2,
      hasLink: true,
      reputationScore: 80,
      isReputationComplete: true,
      conditions: {
        reputationHit: true,
        youngDomain: true,
        credentialForm: false,
        paymentRequest: true,
      },
      textOnlyScore: null,
    });
  });

  it('never exports the text or the links', async () => {
    const exported = JSON.stringify(toScores(await take([FLAGGED])));

    expect(exported).not.toMatch(/registration fee|example-deals/);
  });

  it('waits when the request limit is reached, and then tries again', async () => {
    const wait = jest.fn(async () => {});

    const saved = await take([{ status: 'QUOTA_USED' }, FLAGGED], { wait });

    expect(wait).toHaveBeenCalledTimes(1);
    expect(saved.modules.M2.score).toBe(80);
  });

  it('does not save a message whose AI extraction failed', async () => {
    const extractWithLlm = async () => Promise.reject(new Error('busy'));
    const modules = {
      ...modulesWith([FLAGGED, FLAGGED, FLAGGED]),
      m1: createTextModule({ extractWithLlm, logger }),
    };

    await expect(take([], { modules })).resolves.toBeNull();
  });

  it('saves nothing when the limit stays reached', async () => {
    const used = { status: 'QUOTA_USED' };

    await expect(take([used, used, used])).resolves.toBeNull();
  });

  it('notices when a rule gives another score than before', async () => {
    const saved = await take([FLAGGED]);
    saved.modules.M2.score = 50;

    expect(changedModules(saved)).toEqual(['M2']);
  });

  it('counts requests for each service', async () => {
    const counter = createRequestCounter(async () => 'answer');

    await counter.fetch('https://www.virustotal.com/api/v3/urls/1');
    await counter.fetch('http://127.0.0.1:8090/jobs');

    expect(counter.take()).toEqual({ virusTotal: 1 });
    expect(counter.take()).toEqual({});
  });
});

describe('text-only classifier (B1)', () => {
  const answering = (text) => async () => ({
    ok: true,
    json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }),
  });

  it('returns the likelihood', async () => {
    const classify = createTextOnlyClassifier({
      apiKey: 'k',
      model: 'm',
      fetch: answering('{"scamLikelihood": 85}'),
    });

    await expect(classify('text')).resolves.toBe(85);
  });

  it.each(['no JSON', '{"scamLikelihood": 101}', '{}'])('refuses the answer %s', async (answer) => {
    const classify = createTextOnlyClassifier({
      apiKey: 'k',
      model: 'm',
      fetch: answering(answer),
    });

    await expect(classify('text')).rejects.toThrow('Gemini did not');
  });

  it('is left out without a key', () => {
    expect(createTextOnlyClassifier({ model: 'm' })).toBeNull();
  });
});
