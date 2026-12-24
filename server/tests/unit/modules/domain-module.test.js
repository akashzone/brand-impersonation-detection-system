const { createDomainModule, scoreDomains } = require('../../../src/modules/m3-domains');
const { parseHost, spoofFinding } = require('../../../src/modules/m3-domains/domain-rules');
const { levenshtein } = require('../../../src/modules/m3-domains/levenshtein');
const { createRdapClient } = require('../../../src/modules/m3-domains/rdap');
const { emptyTargets } = require('../../../src/modules/targets');
const { parseModuleResult } = require('../../../src/scoring/module-result');
const { createTestLogger } = require('../../helpers/test-logger');

const NOW = new Date('2026-12-24T10:00:00.000Z');
const daysAgo = (days) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describe('levenshtein', () => {
  it.each([
    ['nike', 'nike', 0],
    ['adidas', 'addidas', 1],
    ['adidas', 'adldas', 1],
    ['kitten', 'sitting', 3],
    ['', 'abc', 3],
  ])('compares %s and %s', (a, b, distance) => {
    expect(levenshtein(a, b)).toBe(distance);
    expect(levenshtein(b, a)).toBe(distance);
  });
});

describe('imitation rules (proposal Table 4.4)', () => {
  it.each([
    ['nike.com', 0],
    ['www.nike.com', 0],
    ['adidas.co.in', 0],
    ['xn--didas-6cd.com', 100],
    ['addidas.com', 90],
    ['gymshrak.com', 65],
    ['nike-collabs.com', 85],
    ['nikecollabs.com', 85],
    ['official-nike.co.in', 85],
    ['gymsharkfans.com', 85],
    ['coca-cola-promo.com', 85],
    ['nike.com.evil.xyz', 85],
    ['nike-login.evil.xyz', 85],
    ['nike.xyz', 60],
    ['adidas.top', 60],
  ])('gives %s %i points', (host, points) => {
    expect(spoofFinding(parseHost(host)).points).toBe(points);
  });

  // The proposal compares letters only for names of five or more characters.
  it.each(['example.com', 'nikon.com', 'puna.com', 'appleton.com', 'puma', 'hmm.com'])(
    'finds nothing in %s',
    (host) => {
      expect(spoofFinding(parseHost(host))).toBeNull();
    },
  );
});

describe('domain module', () => {
  async function check(targets, registered = daysAgo(3000)) {
    const module = createDomainModule({
      getRegistration: async () =>
        registered
          ? { registeredAt: registered, reason: null }
          : { registeredAt: null, reason: 'FAILED' },
      now: () => NOW,
    });
    const observations = await module.collect({ ...emptyTargets(), ...targets });
    return { module, observations, result: parseModuleResult(module.score(observations)) };
  }

  const LINK = { urls: ['https://plain-site.com/a'] };

  it.each([
    [0, 100],
    [6, 100],
    [7, 80],
    [29, 80],
    [30, 55],
    [89, 55],
    [90, 25],
    [364, 25],
    [365, 0],
  ])('gives a domain of %i days %i points', async (days, points) => {
    expect((await check(LINK, daysAgo(days))).result.score).toBe(points);
  });

  it('gives 30 points and is inconclusive when the age is unknown', async () => {
    expect((await check(LINK, null)).result).toMatchObject({ status: 'INCONCLUSIVE', score: 30 });
  });

  it('adds 10 when a domain is new and similar', async () => {
    const { result } = await check({ urls: ['https://addidas.com/'] }, daysAgo(10));

    expect(result.score).toBe(100);
    expect(result.evidence.map(({ ruleId }) => ruleId)).toContain('M3_NEW_AND_SIMILAR');
  });

  it('never mixes findings about different domains', () => {
    const { score } = scoreDomains({
      checkedAt: NOW.toISOString(),
      brands: [],
      agencies: [],
      hosts: [
        { hostname: 'plain-site.com', source: 'SENDER' },
        { hostname: 'nike.xyz', source: 'LINK' },
      ],
      ages: {
        'plain-site.com': { registeredAt: daysAgo(40) },
        'nike.xyz': { registeredAt: daysAgo(4000) },
      },
    });

    expect(score).toBe(60); // not 70
  });

  it('gives 50 points when a brand writes from a free email service', async () => {
    const sender = { senders: ['nike.deals@gmail.com'] };

    expect((await check({ ...sender, brands: ['Nike'] })).result.score).toBe(50);
    expect((await check({ ...sender, agencies: ['Acme Agency'] })).result.score).toBe(50);
    expect((await check(sender)).result.score).toBe(0);
  });

  it('handles links without a domain name', async () => {
    const { result } = await check({ urls: ['http://203.0.113.9/login', 'http://[::1]/'] });

    expect(result.score).toBe(30);
  });

  it('is not applicable without a sender or link', async () => {
    expect((await check({})).result.status).toBe('NOT_APPLICABLE');
  });

  it('includes a domain that the sandbox found later', async () => {
    const { module, observations } = await check(LINK);
    const { observations: found } = await check({ urls: ['https://addidas.com/'] });

    const result = module.score(module.merge(observations, found));

    expect(result.score).toBe(90);
  });

  it('gives the same result again from saved observations', async () => {
    const { result } = await check(LINK, daysAgo(3));

    expect(scoreDomains(structuredClone(result.observations))).toEqual(result);
  });
});

describe('RDAP client', () => {
  const SERVERS = {
    status: 200,
    json: {
      services: [
        [
          ['com', 'xyz'],
          ['http://plain.example/', 'https://rdap.example/v1/'],
        ],
      ],
    },
  };
  let saved;
  let log;

  beforeEach(() => {
    saved = {};
    log = createTestLogger();
  });

  function client(answer) {
    const getJson = jest.fn(async (url) => (url.includes('iana.org') ? SERVERS : answer()));
    const cache = {
      get: async (key) => saved[key] ?? null,
      set: async (key, value) => {
        saved[key] = value;
      },
    };
    return { getJson, getRegistration: createRdapClient({ cache, logger: log.logger, getJson }) };
  }

  it('reads the registration date and remembers it', async () => {
    const events = [
      { eventAction: 'last changed', eventDate: '2026-01-01T00:00:00Z' },
      { eventAction: 'registration', eventDate: '2020-05-06T07:08:09Z' },
    ];
    const { getJson, getRegistration } = client(() => ({ status: 200, json: { events } }));

    expect(await getRegistration('a.com')).toEqual({
      registeredAt: '2020-05-06T07:08:09.000Z',
      reason: null,
    });
    await getRegistration('a.com');

    expect(getJson).toHaveBeenCalledTimes(2); // the server list and the domain
    expect(getJson.mock.calls[1][0]).toBe('https://rdap.example/v1/domain/a.com');
  });

  it.each([
    ['NOT_FOUND', 'a.com', () => ({ status: 404, json: null })],
    ['NO_DATE', 'a.com', () => ({ status: 200, json: { events: [] } })],
    ['NO_DATE', 'a.com', () => ({ status: 200, json: null })],
    ['NO_SERVER', 'a.de', () => ({ status: 200, json: {} })],
    ['FAILED', 'a.com', () => ({ status: 429, json: null })],
  ])('answers %s for %s', async (reason, domain, answer) => {
    expect(await client(answer).getRegistration(domain)).toEqual({ registeredAt: null, reason });
  });

  it('tries once more after a network problem', async () => {
    let calls = 0;
    const { getRegistration } = client(() => {
      calls += 1;
      if (calls === 1) throw new Error('socket hang up');
      return { status: 404, json: null };
    });

    expect((await getRegistration('a.com')).reason).toBe('NOT_FOUND');
  });

  it('does not remember a failure', async () => {
    const { getRegistration } = client(() => Promise.reject(new Error('refused')));

    await getRegistration('a.com');

    expect(saved).not.toHaveProperty(['rdap:domain:a.com']);
  });
});
