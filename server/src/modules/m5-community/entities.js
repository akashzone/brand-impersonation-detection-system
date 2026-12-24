const { parse } = require('tldts');
const { brands } = require('../../../../shared/brands.json');
const freeMailDomains = new Set(require('../../../../shared/free-mail.json'));

const brandNames = new Set(
  brands.flatMap(({ name, aliases }) => [name, ...aliases]).map((name) => name.toLowerCase()),
);
const brandDomains = new Set(brands.flatMap(({ domains }) => domains));

// Free website services give each customer a subdomain, so "evil.github.io" is
// one reported site and "github.io" is not.
function toDomain(value) {
  const { domain, isIp, hostname } = parse(value, { allowPrivateDomains: true });
  return isIp ? hostname : domain;
}

// Brings a reported value into standard form. Returns null if it is not valid.
function normaliseEntity(type, value) {
  const text = value.normalize('NFKC').trim().toLowerCase();
  switch (type) {
    case 'DOMAIN': {
      const domain = toDomain(text);
      return domain && /^[a-z0-9.-]+$/.test(domain) ? domain : null;
    }
    case 'EMAIL':
      return /^[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,250}\.[a-z0-9-]{2,24}$/.test(text) ? text : null;
    case 'HANDLE':
      return /^@?[a-z0-9_.]{2,30}$/.test(text) ? `@${text.replace(/^@/, '')}` : null;
    case 'NAME': {
      const name = text.replace(/\s+/g, ' ');
      return name.length >= 3 && name.length <= 100 ? name : null;
    }
    default:
      return null;
  }
}

// A record about "nike.com" or "gmail.com" would warn about every honest
// message too. The impostor's own address must be reported instead.
function isProtected(type, value) {
  if (type === 'DOMAIN') return brandDomains.has(value) || freeMailDomains.has(value);
  if (type === 'NAME') return brandNames.has(value);
  return false;
}

// Everything in a message that could have a community record.
function entitiesIn({ senders, urls, handles, agencies }) {
  const candidates = [
    ...senders.map((value) => ['EMAIL', value]),
    ...senders.map((value) => ['DOMAIN', value.split('@').pop()]),
    ...urls.map((value) => ['DOMAIN', new URL(value).hostname]),
    ...handles.map((value) => ['HANDLE', value]),
    ...agencies.map((value) => ['NAME', value]),
  ];
  const entities = new Map();
  for (const [type, raw] of candidates) {
    const value = normaliseEntity(type, raw);
    if (value && !isProtected(type, value)) entities.set(`${type} ${value}`, { type, value });
  }
  return [...entities.values()];
}

module.exports = { entitiesIn, isProtected, normaliseEntity };
