// From lowest to highest. There is deliberately no "safe" tier: finding nothing
// doesn't prove that an offer is genuine.
const TIERS = ['UNVERIFIED', 'CAUTION', 'HIGH_RISK'];

const CAUTION_FROM = 34;
const HIGH_RISK_FROM = 67;

// Chooses the tier for a score that is already rounded to a whole number.
function tierForScore(score) {
  // Without this check, a broken score such as NaN would get the lowest tier.
  if (!Number.isInteger(score) || score < 0 || score > 100) {
    throw new Error('A risk score must be a whole number from 0 to 100');
  }

  if (score >= HIGH_RISK_FROM) return 'HIGH_RISK';
  if (score >= CAUTION_FROM) return 'CAUTION';
  return 'UNVERIFIED';
}

module.exports = { TIERS, tierForScore };
