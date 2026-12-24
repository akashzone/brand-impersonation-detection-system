const BOTH_SUSPICIOUS_FROM = 50;
const BOTH_SUSPICIOUS_BONUS = 10;

function assertScore(name, score) {
  // Without this check, a broken score such as NaN would spread to the result.
  if (!Number.isInteger(score) || score < 0 || score > 100) {
    throw new Error(`${name} must be a whole number from 0 to 100`);
  }
}

// Combines the two findings about ONE domain: how new it is, and how much it
// looks like a real brand. The higher one counts, so an old domain never
// cancels out a spoofing finding.
//
// With several domains, call this for each one and use the highest result. One
// domain's age must not be combined with another domain's spoofing score.
function combineDomainScores({ ageScore, spoofScore }) {
  assertScore('ageScore', ageScore);
  assertScore('spoofScore', spoofScore);

  // A new domain that also imitates a brand is worse than either finding alone.
  const areBothSuspicious = ageScore >= BOTH_SUSPICIOUS_FROM && spoofScore >= BOTH_SUSPICIOUS_FROM;
  const bonus = areBothSuspicious ? BOTH_SUSPICIOUS_BONUS : 0;

  return Math.min(100, Math.max(ageScore, spoofScore) + bonus);
}

module.exports = { combineDomainScores };
