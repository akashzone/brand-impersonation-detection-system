const { notApplicable, unavailable } = require('../module-outcomes');
const { attachmentFinding, sharedFileFinding } = require('./file-rules');

const NOT_CHECKED = {
  NOT_CONFIGURED: 'it is not set up',
  QUOTA_USED: 'the request limit was reached',
  UNAVAILABLE: 'it did not answer',
};

const isChecked = ({ status }) => !(status in NOT_CHECKED);

function virusTotalFinding({ status, malicious, engines }, subject) {
  if (status === 'NO_RECORD') {
    return {
      ruleId: 'M2_VIRUSTOTAL_NO_RECORD',
      points: 0,
      description: 'VirusTotal has no record of this. New scam links often have none.',
      subject,
    };
  }
  if (status !== 'FOUND' || malicious === 0) return null;
  const points = malicious >= 5 ? 100 : malicious >= 3 ? 80 : 50;
  return {
    ruleId: 'M2_VIRUSTOTAL_FLAGGED',
    points,
    description: `${malicious} of ${engines} security engines on VirusTotal call this malicious.`,
    subject,
  };
}

function safeBrowsingFinding({ status, threats }, subject) {
  if (status !== 'LISTED') return null;
  return {
    ruleId: 'M2_SAFE_BROWSING_LISTED',
    points: 100,
    description: `Google Safe Browsing lists this link as dangerous (${threats
      .join(', ')
      .toLowerCase()
      .replaceAll('_', ' ')}).`,
    subject,
  };
}

// One line for each service that could not check everything.
function gaps(answers, name) {
  const missing = answers.filter((answer) => !isChecked(answer));
  if (missing.length === 0) return [];
  const reasons = [...new Set(missing.map(({ status }) => NOT_CHECKED[status]))].join(' and ');
  return [
    {
      ruleId: `M2_${name.toUpperCase().replaceAll(' ', '_')}_NOT_CHECKED`,
      points: 0,
      description: `${name} checked ${answers.length - missing.length} of ${answers.length} items, because ${reasons}. This is not a clean result.`,
    },
  ];
}

// Proposal Table 4.3. The score is the highest finding, not the sum.
function score(observations) {
  const { checkedAt, links, attachmentNames, files } = observations;
  if (links.length + attachmentNames.length + files.length === 0) {
    return notApplicable('M2', 'The message contains no link or attachment.');
  }

  const findings = [
    ...links.flatMap(({ url, safeBrowsing, virusTotal }) => [
      safeBrowsingFinding(safeBrowsing, url),
      virusTotalFinding(virusTotal, url),
      sharedFileFinding(url),
    ]),
    ...attachmentNames.map((name) => attachmentFinding(name)),
    ...files.flatMap(({ name, kind, sha256, sourceUrl, virusTotal }) => [
      attachmentFinding(name, kind),
      sharedFileFinding(sourceUrl, name),
      virusTotalFinding(virusTotal, `${name} (${sha256.slice(0, 12)}…)`),
    ]),
  ]
    .filter(Boolean)
    .sort((a, b) => b.points - a.points);

  if (attachmentNames.length > 0) {
    findings.push({
      ruleId: 'M2_FILE_NOT_INSPECTED',
      points: 0,
      description: 'Only the names of mentioned files were checked, not the files themselves.',
    });
  }

  const safeBrowsing = links.map((link) => link.safeBrowsing);
  const virusTotal = [...links, ...files].map((item) => item.virusTotal);
  const evidence = [
    ...findings,
    ...gaps(safeBrowsing, 'Safe Browsing'),
    ...gaps(virusTotal, 'VirusTotal'),
  ];
  const highest = findings[0]?.points ?? 0;
  const lookups = [...safeBrowsing, ...virusTotal];

  // Nothing was looked up and no file name was suspicious: we know nothing.
  if (highest === 0 && lookups.length > 0 && !lookups.some(isChecked)) {
    return unavailable('M2', 'The links could not be checked. This is not a clean result.', {
      observations,
      evidence,
      checkedAt,
    });
  }

  return {
    module: 'M2',
    status: lookups.every(isChecked) ? 'APPLIED' : 'INCONCLUSIVE',
    score: highest,
    evidence,
    explanation:
      highest > 0
        ? 'The score comes from the most serious finding about a link or file.'
        : 'No indicator was found. New scam links are often not on any list yet.',
    observations,
    checkedAt,
  };
}

function createReputationModule({ safeBrowsing, virusTotal, now = () => new Date() }) {
  async function collect({ urls, attachmentNames, fileHashes }, { signal } = {}) {
    const checkedAt = now().toISOString();
    const [listed, records, files] = await Promise.all([
      safeBrowsing(urls, { signal }),
      Promise.all(urls.map((url) => virusTotal.checkUrl(url, { signal }))),
      Promise.all(
        fileHashes.map(async (file) => ({
          ...file,
          virusTotal: await virusTotal.checkFile(file.sha256, { signal }),
        })),
      ),
    ]);
    return {
      checkedAt,
      links: urls.map((url, index) => ({
        url,
        safeBrowsing: listed[url],
        virusTotal: records[index],
      })),
      attachmentNames,
      files,
    };
  }

  function merge(first, second) {
    return {
      ...first,
      links: [...first.links, ...second.links],
      attachmentNames: [...first.attachmentNames, ...second.attachmentNames],
      files: [...first.files, ...second.files],
    };
  }

  return { id: 'M2', timeoutMs: 30_000, collect, merge, score };
}

module.exports = { createReputationModule, scoreReputation: score };
