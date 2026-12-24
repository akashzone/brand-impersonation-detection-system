const {
  entitiesIn,
  isProtected,
  normaliseEntity,
} = require('../../../src/modules/m5-community/entities');
const { emptyTargets } = require('../../../src/modules/targets');

describe('community entities', () => {
  it.each([
    ['DOMAIN', 'https://WWW.Evil-Deals.com/login?x=1', 'evil-deals.com'],
    ['DOMAIN', 'shop.evil.co.in', 'evil.co.in'],
    ['DOMAIN', 'evil.github.io', 'evil.github.io'],
    ['DOMAIN', 'not a domain', null],
    ['EMAIL', ' Deals@Evil.com ', 'deals@evil.com'],
    ['EMAIL', 'evil.com', null],
    ['HANDLE', 'Nike_Deals', '@nike_deals'],
    ['HANDLE', 'two words', null],
    ['NAME', 'Acme   Agency', 'acme agency'],
  ])('brings the %s "%s" into standard form', (type, value, expected) => {
    expect(normaliseEntity(type, value)).toBe(expected);
  });

  it.each([
    ['DOMAIN', 'nike.com', true],
    ['DOMAIN', 'gmail.com', true],
    ['NAME', 'nike', true],
    ['DOMAIN', 'nike-collabs.xyz', false],
    ['EMAIL', 'nike.deals@gmail.com', false],
  ])('protects real brands and public services: %s %s', (type, value, expected) => {
    expect(isProtected(type, value)).toBe(expected);
  });

  it('never looks up a public email service or a brand itself', () => {
    const targets = {
      ...emptyTargets(),
      brands: ['Nike'],
      agencies: ['Nike', 'Acme Agency'],
      senders: ['x@gmail.com'],
      urls: ['https://nike.com/', 'https://a.evil.xyz/1', 'https://b.evil.xyz/2'],
    };

    expect(entitiesIn(targets)).toEqual([
      { type: 'EMAIL', value: 'x@gmail.com' },
      { type: 'DOMAIN', value: 'evil.xyz' },
      { type: 'NAME', value: 'acme agency' },
    ]);
  });
});
