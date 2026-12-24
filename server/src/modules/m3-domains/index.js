const { domainToASCII } = require('node:url');
const { combineDomainScores } = require('../../scoring/domain-score');
const { notApplicable } = require('../module-outcomes');
const { ageFinding, freeMailFinding, parseHost, spoofFinding } = require('./domain-rules');

function hostsIn({ senders, urls }) {
  const hosts = [
    ...senders.map((email) => ({ hostname: email.split('@').pop(), source: 'SENDER' })),
    ...urls.map((url) => ({ hostname: new URL(url).hostname, source: 'LINK' })),
  ];
  return hosts
    .map(({ hostname, source }) => ({
      hostname: hostname.startsWith('[') ? hostname : domainToASCII(hostname),
      source,
    }))
    .filter(({ hostname }) => hostname);
}

// Everything found about one host. Findings about different domains are never
// mixed, because the +10 rule is about one domain that is both new and similar.
function checkHost({ hostname, source }, { ages, claims, checkedAt }) {
  const host = parseHost(hostname);
  const subject = host.domain ?? hostname;
  if (!host.domain) {
    const finding = {
      ruleId: 'M3_NO_DOMAIN_NAME',
      points: 30,
      description: 'This link uses a number instead of a domain name, so its age is unknown.',
      subject,
    };
    return { score: 30, evidence: [finding], isAgeKnown: true };
  }

  const registeredAt = ages[host.domain]?.registeredAt ?? null;
  const age = ageFinding(registeredAt, checkedAt);
  const spoof = (source === 'SENDER' && freeMailFinding(host.domain, claims)) || spoofFinding(host);
  const score = combineDomainScores({
    ageScore: age.points,
    spoofScore: spoof?.points ?? 0,
  });

  const evidence = [age, spoof].filter(Boolean).map(({ ruleId, points, description }) => ({
    ruleId,
    points,
    description,
    // The whole host shows where the brand name was, as in nike.com.evil.xyz.
    subject: spoof?.points > 0 && ruleId === spoof.ruleId ? host.hostname : subject,
  }));
  if (age.points >= 50 && spoof?.points >= 50) {
    evidence.push({
      ruleId: 'M3_NEW_AND_SIMILAR',
      points: 10,
      description: 'This domain is both new and similar to a brand.',
      subject,
    });
  }
  return { score, evidence, isAgeKnown: Boolean(registeredAt) };
}

function score(observations) {
  const { checkedAt, brands, agencies, hosts, ages } = observations;
  if (hosts.length === 0) {
    return notApplicable('M3', 'The message contains no sender address or link to check.');
  }

  const claims = [...brands, ...agencies];
  const checks = hosts
    .map((host) => checkHost(host, { ages, claims, checkedAt }))
    .sort((a, b) => b.score - a.score);
  const highest = checks[0].score;
  const seen = new Set();
  const evidence = checks
    .flatMap((check) => check.evidence)
    .filter(({ ruleId, subject }) => {
      const key = `${ruleId} ${subject}`;
      return !seen.has(key) && seen.add(key);
    });

  return {
    module: 'M3',
    // The proposal gives points for an unknown age, but it is still a gap.
    status: checks.every(({ isAgeKnown }) => isAgeKnown) ? 'APPLIED' : 'INCONCLUSIVE',
    score: highest,
    evidence,
    explanation:
      highest > 0
        ? 'The score comes from the most suspicious domain in the message.'
        : 'The domains are not new and do not imitate a brand on our list.',
    observations,
    checkedAt,
  };
}

function createDomainModule({ getRegistration, now = () => new Date() }) {
  async function collect(targets, { signal } = {}) {
    const checkedAt = now().toISOString();
    const hosts = hostsIn(targets);
    const domains = [
      ...new Set(hosts.map(({ hostname }) => parseHost(hostname).domain).filter(Boolean)),
    ];
    const ages = await Promise.all(
      domains.map(async (domain) => [domain, await getRegistration(domain, { signal })]),
    );
    return {
      checkedAt,
      brands: targets.brands,
      agencies: targets.agencies,
      hosts,
      ages: Object.fromEntries(ages),
    };
  }

  function merge(first, second) {
    return {
      ...first,
      hosts: [...first.hosts, ...second.hosts],
      ages: { ...second.ages, ...first.ages },
    };
  }

  return { id: 'M3', timeoutMs: 20_000, collect, merge, score };
}

module.exports = { createDomainModule, scoreDomains: score };
