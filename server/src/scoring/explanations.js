// Every sentence here is fixed text written by us. Nothing comes from the LLM
// or from the message, so hidden instructions in a message can't change it.
const MODULE_NAMES = {
  M1: 'Text analysis',
  M2: 'Link and file reputation',
  M3: 'Domain analysis',
  M4: 'Webpage analysis',
  M5: 'Community database',
};

const TIER_TEXT = {
  UNVERIFIED: 'No indicators found. This does not verify the message or the sender.',
  CAUTION:
    'Some warning signs were found. Confirm the offer through the official website of the brand before you reply.',
  HIGH_RISK:
    'Strong warning signs were found. Do not open links or files, pay anything or share personal details.',
};

const LOW_SCORE_TEXT =
  'Some warning signs were found, but too few for a higher level. This does not verify the message or the sender.';

// "No indicators found" would be wrong above a list of findings.
function explainTier(tier, score) {
  return tier === 'UNVERIFIED' && score > 0 ? LOW_SCORE_TEXT : TIER_TEXT[tier];
}

const STATUS_TEXT = {
  NOT_APPLICABLE: 'There was nothing for this check to look at.',
  UNAVAILABLE: 'This check could not be done, so it says nothing about the message.',
  INCONCLUSIVE: 'This check was only partly possible, so something may have been missed.',
  FAILED:
    'This check stopped because of a technical problem, so it says nothing about the message.',
};

const INCOMPLETE_TEXT =
  'Incomplete analysis: some checks could not be finished, so the real risk may be higher.';

function explainModule({ module, status, points }) {
  if (status === 'APPLIED') {
    return points > 0
      ? `${MODULE_NAMES[module]} added ${points} points to the score.`
      : `${MODULE_NAMES[module]} found no indicators.`;
  }
  const added = points > 0 ? ` It added ${points} points to the score.` : '';
  return `${STATUS_TEXT[status]}${added}`;
}

function explainCommunity({ outcome, reports, tier, tierFromScore }) {
  const texts = {
    NOTHING_TO_LOOK_UP: 'There was no sender, brand or link to look up.',
    NOT_CHECKED: 'The community database could not be checked, so a report may have been missed.',
    NO_RECORD: 'No community record was found. This is not evidence that the sender is genuine.',
  };
  if (texts[outcome]) return texts[outcome];

  const count = reports === 1 ? '1 moderated report' : `${reports} independent moderated reports`;
  const effect =
    tier === tierFromScore
      ? 'The risk level was already the highest.'
      : 'This raised the risk level.';
  return `Creators have reported a sender, brand or link in this message (${count}). ${effect}`;
}

module.exports = {
  INCOMPLETE_TEXT,
  LOW_SCORE_TEXT,
  MODULE_NAMES,
  STATUS_TEXT,
  TIER_TEXT,
  explainTier,
  explainCommunity,
  explainModule,
};
