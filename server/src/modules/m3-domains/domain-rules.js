const { domainToUnicode } = require('node:url');
const { parse } = require('tldts');
const { brands } = require('../../../../shared/brands.json');
const freeMailDomains = new Set(require('../../../../shared/free-mail.json'));
const { levenshtein } = require('./levenshtein');

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_LABEL_FOR_DISTANCE = 5;
// "gymsharkdeals" can only mean Gymshark, but "appleton" doesn't mean Apple.
// A shorter brand must therefore be joined to one of the words below.
const MIN_LABEL_FOR_JOINED = 7;
const LURE_WORDS =
  /^(?:collabs?|collaborations?|partners?|partnerships?|brands?|official|promos?|promotions?|deals?|offers?|media|team|support|careers?|jobs?|ambassadors?|creators?|influencers?|sponsors?|sponsorships?|campaigns?|shop|store|gifts?|rewards?|login|secure|security|verify|verification|help|global|india|agency|marketing|pr|hq|inc)$/;

const verifiedDomains = new Map(
  brands.flatMap((brand) => brand.domains.map((domain) => [domain, brand.name])),
);
const brandLabels = brands.flatMap(({ name, labels }) => labels.map((label) => ({ name, label })));

// Splits a host name into the parts that the rules need. The Public Suffix
// List knows that the name owners register is "brand.co.in" and not "co.in".
function parseHost(host) {
  const { hostname, domain, domainWithoutSuffix, subdomain, isIp } = parse(host);
  return { hostname, domain, label: domainWithoutSuffix, subdomain, isIp: Boolean(isIp) };
}

function isVerifiedDomain(domain) {
  return verifiedDomains.has(domain);
}

function ageDays(registeredAt, checkedAt) {
  return Math.max(0, Math.floor((Date.parse(checkedAt) - Date.parse(registeredAt)) / DAY_MS));
}

// The age part of proposal Table 4.4.
function ageFinding(registeredAt, checkedAt) {
  if (!registeredAt) {
    return {
      ruleId: 'M3_AGE_UNKNOWN',
      points: 30,
      description: 'Age unknown: no registration date could be found for this domain.',
    };
  }
  const days = ageDays(registeredAt, checkedAt);
  const age = days === 1 ? '1 day' : `${days} days`;
  if (days < 7) return newDomain('M3_AGE_UNDER_7_DAYS', 100, age);
  if (days < 30) return newDomain('M3_AGE_7_TO_29_DAYS', 80, age);
  if (days < 90) return newDomain('M3_AGE_30_TO_89_DAYS', 55, age);
  if (days < 365) return newDomain('M3_AGE_90_TO_364_DAYS', 25, age);
  return {
    ruleId: 'M3_AGE_OVER_1_YEAR',
    points: 0,
    description: 'This domain is more than a year old. Old domains can be malicious too.',
  };
}

function newDomain(ruleId, points, age) {
  return { ruleId, points, description: `This domain was registered only ${age} ago.` };
}

// "nike-collabs", "nikecollabs" and "coca-cola-promo", but not "nikelodeon".
function containsBrand(part, label) {
  if (part === label) return false;
  if (`-${part}-`.includes(`-${label}-`)) return true;
  const rest = part.startsWith(label)
    ? part.slice(label.length)
    : part.endsWith(label)
      ? part.slice(0, -label.length)
      : null;
  if (!rest) return false;
  return label.length >= MIN_LABEL_FOR_JOINED || LURE_WORDS.test(rest.replace(/^-|-$|\d+/g, ''));
}

function imitation(ruleId, points, brand, description) {
  return { ruleId, points, brand, description };
}

// The imitation part of proposal Table 4.4. Returns the strongest finding.
function spoofFinding(host) {
  const { hostname, domain, label, subdomain } = host;
  if (!domain) return null;

  if (isVerifiedDomain(domain)) {
    return imitation(
      'M3_KNOWN_BRAND_DOMAIN',
      0,
      verifiedDomains.get(domain),
      `This is a known domain of ${verifiedDomains.get(domain)}. That does not prove that the message is genuine.`,
    );
  }

  if (hostname.split('.').some((part) => part.startsWith('xn--'))) {
    return imitation(
      'M3_LOOKALIKE_LETTERS',
      100,
      null,
      `This domain uses special letters that can look like ordinary ones. It is shown as "${domainToUnicode(hostname)}".`,
    );
  }

  // In "nike.com.evil.xyz" the brand is only a subdomain of evil.xyz.
  const subdomains = subdomain ? subdomain.split('.') : [];
  const inSubdomain = brandLabels.find(({ label: brand }) =>
    subdomains.some((part) => part === brand || containsBrand(part, brand)),
  );
  const combined =
    brandLabels.find(({ label: brand }) => containsBrand(label, brand)) ?? inSubdomain;

  let closest = null;
  for (const { name, label: brand } of brandLabels) {
    if (brand.length < MIN_LABEL_FOR_DISTANCE) continue;
    if (Math.abs(brand.length - label.length) > 2) continue;
    const distance = levenshtein(label, brand);
    if (distance > 0 && distance <= 2 && distance < (closest?.distance ?? 3)) {
      closest = { name, distance };
    }
  }

  const sameLabel = brandLabels.find(({ label: brand }) => brand === label);
  if (closest?.distance === 1 && !sameLabel) {
    return imitation(
      'M3_ONE_LETTER_FROM_BRAND',
      90,
      closest.name,
      `This domain is one letter away from ${closest.name}.`,
    );
  }
  if (combined) {
    return imitation(
      'M3_BRAND_WITH_EXTRA_WORDS',
      85,
      combined.name,
      `This domain contains the name ${combined.name} but is not a known domain of that brand.`,
    );
  }
  if (sameLabel) {
    return imitation(
      'M3_BRAND_UNDER_OTHER_ENDING',
      60,
      sameLabel.name,
      `This domain uses the name ${sameLabel.name} with an ending that is not on our list for that brand.`,
    );
  }
  if (closest) {
    return imitation(
      'M3_TWO_LETTERS_FROM_BRAND',
      65,
      closest.name,
      `This domain is two letters away from ${closest.name}.`,
    );
  }
  return null;
}

// A company that writes from Gmail. Applies to senders only.
function freeMailFinding(domain, claims) {
  if (!freeMailDomains.has(domain) || claims.length === 0) return null;
  return {
    ruleId: 'M3_BRAND_WITH_FREE_MAIL',
    points: 50,
    description: `The message speaks for ${claims[0]}, but the sender uses a free email service.`,
  };
}

module.exports = { ageFinding, freeMailFinding, isVerifiedDomain, parseHost, spoofFinding };
