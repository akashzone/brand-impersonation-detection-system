const { extractEntities } = require('../../../src/modules/m1-extraction/extract-entities');

const targets = (text, options) => extractEntities(text, options).targets;

describe('extractEntities', () => {
  it('finds everything in a typical scam message', () => {
    const text = `Hi! Nike Partnerships here (campaign@nike-collabs.xyz). Download MediaKit_2026.zip
      from hxxps://nike-brief[.]top/login. Pay Rs 1,499 today. @nike_deals`;

    expect(targets(text)).toMatchObject({
      brands: ['Nike'],
      senders: ['campaign@nike-collabs.xyz'],
      urls: ['https://nike-brief.top/login'],
      attachmentNames: ['MediaKit_2026.zip'],
      handles: ['@nike_deals'],
    });
    expect(extractEntities(text).amounts).toEqual(['Rs 1,499']);
  });

  it.each([
    ['See https://a.example.com/x?y=1.', ['https://a.example.com/x?y=1']],
    ['(https://a.com/b)', ['https://a.com/b']],
    ['visit www.nike.com now', ['http://www.nike.com/']],
    ['go to brand-deal.co.in/form', ['http://brand-deal.co.in/form']],
    ['https://nike.com@evil.xyz/', ['https://nike.com@evil.xyz/']],
    ['n\u200bike-deal.xyz', ['http://nike-deal.xyz/']],
    ['mail me at a@brand.com', []],
    ['See you.In the end, e.g. now...', []],
    ['open MediaKit.zip', []],
    ['javascript:alert(1) file:///etc/passwd', []],
  ])('finds the links in "%s"', (text, urls) => {
    expect(targets(text).urls).toEqual(urls);
  });

  it('keeps lookalike letters, so that M3 can see them', () => {
    expect(targets('visit аdidas.com').urls).toEqual([new URL('http://аdidas.com').href]);
  });

  it.each([
    ['We are from NIKE', ['Nike']],
    ['Post it on Instagram and YouTube', []],
    ['This is the Instagram Support team', ['Instagram']],
    ['message from Meta Team', ['Meta']],
    ['I like zara and puma cats', []],
    ['Nikeish shoes', []],
  ])('finds the brands in "%s"', (text, brands) => {
    expect(targets(text).brands).toEqual(brands);
  });

  it('adds the sender that was given separately', () => {
    expect(targets('hello', { senderEmail: 'Deals@Brand.com' }).senders).toEqual([
      'deals@brand.com',
    ]);
  });

  it('limits how much one message can cause to be checked', () => {
    const text = Array.from({ length: 50 }, (_, i) => `https://site${i}.com/`).join(' ');

    expect(targets(text).urls).toHaveLength(10);
  });

  it.each(['a.'.repeat(10_000), '@'.repeat(20_000), 'http://'.repeat(3_000), 'a '.repeat(10_000)])(
    'stays fast on hostile text',
    (text) => {
      const startedAt = performance.now();
      extractEntities(text);
      expect(performance.now() - startedAt).toBeLessThan(1_000);
    },
  );
});
