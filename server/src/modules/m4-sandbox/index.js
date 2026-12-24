const { notApplicable, unavailable } = require('../module-outcomes');
const { emptyTargets } = require('../targets');
const { isVerifiedDomain } = require('../m3-domains/domain-rules');
const { checkPage, domainOf } = require('./page-rules');

// Opening a page takes several seconds, so one message can't ask for many.
const MAX_PAGES = 3;

function score(observations) {
  const { checkedAt, linkCount, pages, problem } = observations;
  if (linkCount === 0) return notApplicable('M4', 'The message contains no link to open.');
  if (problem) {
    return unavailable('M4', 'The sandbox did not answer, so no link was opened.', {
      observations,
      checkedAt,
    });
  }

  const checks = pages.map(checkPage).sort((a, b) => b.score - a.score);
  const evidence = checks.flatMap((check) => check.evidence);
  const isEveryLinkOpened = pages.length === linkCount;
  if (!isEveryLinkOpened) {
    evidence.push({
      ruleId: 'M4_LINKS_NOT_OPENED',
      points: 0,
      description: `Only ${pages.length} of ${linkCount} links were opened.`,
    });
  }

  const highest = checks[0].score;
  return {
    module: 'M4',
    status:
      isEveryLinkOpened && checks.every(({ isConclusive }) => isConclusive)
        ? 'APPLIED'
        : 'INCONCLUSIVE',
    score: highest,
    evidence,
    explanation:
      highest > 0
        ? 'The score comes from the page that behaved most suspiciously.'
        : 'The opened pages showed none of the behaviour that we look for.',
    observations,
    checkedAt,
  };
}

// What M2, M3 and M5 should check as well: where the links really lead, and
// the files that they downloaded.
function findDiscoveries(pages) {
  const visits = pages.flatMap(({ computer, phone }) => [computer, phone]);
  return {
    ...emptyTargets(),
    urls: [...new Set(visits.map(({ finalUrl }) => finalUrl).filter(Boolean))],
    fileHashes: [
      ...new Map(
        visits
          .flatMap(({ downloads }) => downloads)
          .filter(({ sha256 }) => sha256)
          .map(({ sha256, name, kind, url }) => [sha256, { sha256, name, kind, sourceUrl: url }]),
      ).values(),
    ],
  };
}

// cleanScreenshot draws a picture again, because its bytes come from the sandbox.
function createSandboxModule({ openPages, cleanScreenshot, logger, now = () => new Date() }) {
  async function collect({ urls }, { signal } = {}) {
    const checkedAt = now().toISOString();
    const base = { checkedAt, linkCount: urls.length, pages: [], screenshots: [] };
    if (urls.length === 0) return base;

    // Links to unknown domains are more interesting than links to nike.com.
    const chosen = [...urls]
      .sort((a, b) => isVerifiedDomain(domainOf(a)) - isVerifiedDomain(domainOf(b)))
      .slice(0, MAX_PAGES);
    let opened;
    try {
      opened = await openPages(chosen, { signal });
    } catch (error) {
      logger.warn({ err: error }, 'The sandbox could not open the links');
      return { ...base, problem: 'NO_ANSWER' };
    }
    if (opened.length !== chosen.length) return { ...base, problem: 'NO_ANSWER' };

    const screenshots = [];
    for (const { url, computer } of opened) {
      if (!computer.screenshot) continue;
      const image = await cleanScreenshot(Buffer.from(computer.screenshot, 'base64')).catch(
        () => null,
      );
      if (image) screenshots.push({ url: computer.finalUrl ?? url, image });
    }
    const withoutPicture = ({ screenshot: _screenshot, ...visit }) => visit;
    const pages = opened.map(({ computer, phone }, index) => ({
      url: chosen[index],
      computer: withoutPicture(computer),
      phone: withoutPicture(phone),
    }));
    return { ...base, pages, screenshots, discovered: findDiscoveries(pages) };
  }

  return {
    id: 'M4',
    timeoutMs: 150_000,
    collect,
    // The pictures and discoveries are used elsewhere and not for the score.
    score: ({ screenshots: _screenshots, discovered: _discovered, ...observations }) =>
      score(observations),
  };
}

module.exports = { createSandboxModule, scoreSandbox: score };
