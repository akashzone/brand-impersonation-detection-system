const { parse } = require('tldts');
const { brands } = require('../../../../shared/brands.json');
const fileTypes = require('../../../../shared/file-types.json');
const { emptyTargets } = require('../targets');

// Enough for a real offer, but one message can't use up the API quotas.
const MAX_PER_KIND = 10;

// "name.com" is nearly always a website and not a DOS program.
const ALL_EXTENSIONS = Object.values(fileTypes)
  .flat()
  .filter((extension) => extension !== 'com');
const EMAIL = /[a-z0-9._%+-]{1,64}@(?:[\p{L}\p{N}-]{1,63}\.){1,8}[a-z]{2,24}/giu;
const FULL_URL = /\bhttps?:\/\/[^\s<>"'`{}|\\^]{3,2048}/gi;
const BARE_DOMAIN =
  /(?<![@\w./-])(?:[\p{L}\p{N}-]{1,63}\.){1,8}[a-z]{2,24}(?:\/[^\s<>"'`]{0,2000})?/giu;
const FILE_NAME = new RegExp(
  `(?<![\\w/@.])[\\w()&+-][\\w .()&+-]{0,80}?\\.(?:${ALL_EXTENSIONS.join('|')})(?![\\w/-]|\\.\\w)`,
  'gi',
);
const HANDLE = /(?<![\w.@/])@[a-z0-9_][a-z0-9_.]{1,29}\b(?!\.[a-z])/gi;
const AMOUNT = /(?:₹|\$|€|£|\b(?:rs\.?|inr|usd|eur|gbp)\s?)\s?\d[\d,]*(?:\.\d{1,2})?/gi;

// People and scammers write links so that they can't be clicked: hxxp, [.]
function refang(text) {
  return text
    .normalize('NFC')
    .replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '')
    .replace(/\bhxxp/gi, 'http')
    .replace(/\s?[[({]\s?(?:\.|dot)\s?[\])}]\s?/gi, '.')
    .replace(/\s?[[({]\s?(?:@|at)\s?[\])}]\s?/gi, '@');
}

// Returns the address in standard form, or null if it isn't a web address.
function normaliseUrl(value) {
  const trimmed = value.replace(/[.,;:!?)\]}'"*]+$/, '');
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  if (!URL.canParse(withScheme)) return null;
  const url = new URL(withScheme);
  url.hash = '';
  return url.href;
}

function unique(items) {
  return [...new Set(items)].slice(0, MAX_PER_KIND);
}

function escapeForRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Matches a name as written or in capitals, because "apple" in lower case is
// usually not the brand. Many honest messages mention a platform, such as "post
// it on Instagram", so a platform counts only if the sender claims to be it.
function findBrands(text) {
  const isMentioned = ({ name, aliases, isPlatform }) =>
    [name, ...aliases]
      .flatMap((value) => [value, value.toUpperCase()])
      .map(escapeForRegex)
      .some((form) => {
        const pattern = isPlatform
          ? `(?:from|behalf of|representing|at|with)\\s+(?:the\\s+)?${form}(?:\\s+(?:team|support|partner\\w*))|${form}\\s+(?:Partner\\w*|Support|Team|Creators?\\s+(?:Team|Program)|Official|Security|Copyright)`
          : form;
        return new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, 'u').test(text);
      });

  return brands.filter(isMentioned).map(({ name }) => name);
}

function findUrls(text) {
  const full = text.match(FULL_URL) ?? [];
  // Remove what is already known, so that "a@b.com" isn't read as a link.
  const rest = text.replace(FULL_URL, ' ').replace(EMAIL, ' ').replace(FILE_NAME, ' ');
  const bare = (rest.match(BARE_DOMAIN) ?? []).filter((value) => {
    const { domain, isIcann, hostname } = parse(value);
    // "See you.In the end" is a missing space, not a link.
    const isMissingSpace = /\.[A-Z][a-z]+$/.test(value.slice(0, hostname?.length));
    return Boolean(domain && isIcann) && !isMissingSpace;
  });
  return [...full, ...bare].map(normaliseUrl).filter(Boolean);
}

// Finds links, senders, files, handles and brands with fixed rules only.
function extractEntities(originalText, { senderEmail } = {}) {
  const text = refang(originalText);
  const withoutUrls = text.replace(FULL_URL, ' ');
  const emails = withoutUrls.match(EMAIL) ?? [];

  return {
    targets: {
      ...emptyTargets(),
      brands: unique(findBrands(text)),
      senders: unique([senderEmail, ...emails].filter(Boolean).map((email) => email.toLowerCase())),
      handles: unique(
        (withoutUrls.replace(EMAIL, ' ').match(HANDLE) ?? []).map((handle) =>
          handle.toLowerCase().replace(/\.$/, ''),
        ),
      ),
      urls: unique(findUrls(text)),
      attachmentNames: unique(
        (withoutUrls.replace(EMAIL, ' ').match(FILE_NAME) ?? []).map((name) =>
          name.trim().split(/\s+/).pop(),
        ),
      ),
    },
    amounts: unique(text.match(AMOUNT) ?? []),
  };
}

module.exports = { extractEntities, normaliseUrl, refang };
