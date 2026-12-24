const { parse } = require('tldts');
const { brands } = require('../../../../shared/brands.json');
const { isVerifiedDomain } = require('../m3-domains/domain-rules');

const EMPTY_TEXT_LENGTH = 20;
const REFUSED = [401, 403, 429, 503];

const domainOf = (url) => {
  const { domain, hostname } = parse(url);
  return domain ?? hostname;
};

// Brands that the page shows in its title, site name, logos or main heading.
function shownBrands({ title, siteName, logos, headings }) {
  const text = [title, siteName, ...logos, ...headings].join('\n').toLowerCase();
  return brands.filter(({ name, aliases }) =>
    [name, ...aliases].some((value) => {
      const escaped = value.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(text);
    }),
  );
}

// Reasons to think that the page doesn't show us what it shows others.
function cloakingReason({ computer, phone }) {
  const visits = [computer, phone];
  const contents = visits.map(({ content }) => content);
  if (contents.some((content) => content?.hasChallenge)) return 'it asked for a human check';
  if (visits.some(({ outcome, status }) => outcome === 'LOADED' && REFUSED.includes(status))) {
    return 'it refused our browser';
  }
  if (
    contents.some(
      (content) => content && content.textLength < EMPTY_TEXT_LENGTH && content.imageCount === 0,
    )
  ) {
    return 'it was empty';
  }
  if (contents.every(Boolean)) {
    const [a, b] = contents;
    const isDifferent =
      domainOf(computer.finalUrl) !== domainOf(phone.finalUrl) ||
      a.hasPasswordField !== b.hasPasswordField ||
      a.hasOtpField !== b.hasOtpField;
    if (isDifferent) return 'a computer and a phone were shown different pages';
  }
  return null;
}

// Proposal Table 4.5 for one page. Its points are added up, to at most 100.
function checkPage(page) {
  const { url, computer, phone } = page;
  const visits = [computer, phone];
  const evidence = [];
  const add = (ruleId, points, description, subject = url) =>
    evidence.push({ ruleId, points, description, subject });

  if (visits.every(({ outcome }) => outcome === 'BLOCKED' || outcome === 'UNREACHABLE')) {
    const isBlocked = visits.some(({ outcome }) => outcome === 'BLOCKED');
    add(
      'M4_UNREACHABLE',
      0,
      isBlocked
        ? 'This link leads to an address that is not public, so it was not opened.'
        : 'This page could not be reached. Scam pages are often online only for a short time.',
    );
    return { score: 0, evidence, isConclusive: false };
  }

  const loaded = visits.filter(({ content }) => content);
  const login = loaded.find(
    ({ content, finalUrl }) =>
      (content.hasPasswordField || content.hasOtpField) && !isVerifiedDomain(domainOf(finalUrl)),
  );
  if (login) {
    add(
      'M4_LOGIN_FORM',
      40,
      'This page asks for a password or one-time code, and its domain is not a known brand domain.',
      login.finalUrl,
    );
  }

  const imitation = loaded
    .map(({ content, finalUrl }) => ({ finalUrl, shown: shownBrands(content) }))
    .find(({ finalUrl, shown }) => shown.length > 0 && !isVerifiedDomain(domainOf(finalUrl)));
  if (imitation) {
    add(
      'M4_BRAND_ON_OTHER_DOMAIN',
      30,
      `This page shows the name ${imitation.shown[0].name}, but ${domainOf(imitation.finalUrl)} is not a known domain of that brand.`,
      imitation.finalUrl,
    );
  }

  const download = visits.flatMap(({ downloads }) => downloads)[0];
  if (download) {
    add(
      'M4_AUTOMATIC_DOWNLOAD',
      40,
      'This page started a download by itself. The file was not opened.',
      download.name,
    );
  }

  const longest = computer.addresses.length >= phone.addresses.length ? computer : phone;
  const hops = longest.addresses.length - 1;
  if (visits.some(({ addresses }) => new Set(addresses.map(domainOf)).size > 1)) {
    add('M4_OTHER_DOMAIN', 10, 'This link leads to a different domain.', longest.addresses.at(-1));
  }
  if (hops >= 3) add('M4_MANY_REDIRECTS', 10, `This link was redirected ${hops} times.`);

  const reason = cloakingReason(page);
  if (reason) {
    add(
      'M4_POSSIBLE_CLOAKING',
      15,
      `This page may hide its real content from us, because ${reason}.`,
    );
  }

  return {
    score: Math.min(
      100,
      evidence.reduce((sum, { points }) => sum + points, 0),
    ),
    evidence,
    isConclusive: !reason,
  };
}

module.exports = { checkPage, domainOf };
