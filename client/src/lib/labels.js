export const TIERS = {
  UNVERIFIED: { name: 'Unverified', text: 'text-unverified', fill: 'bg-unverified' },
  CAUTION: { name: 'Caution', text: 'text-caution', fill: 'bg-caution' },
  HIGH_RISK: { name: 'High risk', text: 'text-high', fill: 'bg-high' },
};

export const STATUSES = {
  APPLIED: 'Checked',
  NOT_APPLICABLE: 'Nothing to check',
  UNAVAILABLE: 'Not checked',
  INCONCLUSIVE: 'Partly checked',
  FAILED: 'Failed',
};

export const STAGES = [
  ['EXTRACTING', 'Reading the message'],
  ['CHECKING', 'Checking links, domains, pages and community reports'],
  ['SCORING', 'Working out the score'],
];

export const ENTITY_TYPES = {
  DOMAIN: 'Website or domain',
  EMAIL: 'Email address',
  HANDLE: 'Social media handle',
  NAME: 'Agency name',
};

export const CATEGORIES = {
  ALL: 'All or other',
  FITNESS: 'Fitness',
  SKINCARE: 'Skincare',
  FOOD: 'Food',
  APPAREL: 'Apparel',
};

export const MODERATION_STATUSES = {
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under review',
  PUBLISHED: 'Published',
  REJECTED: 'Rejected',
};

export const DECISIONS = {
  START_REVIEW: 'Start review',
  PUBLISH: 'Publish',
  REJECT: 'Reject',
  TAKE_DOWN: 'Take down',
  REOPEN: 'Reopen',
};

// The same table as in the API, which has the last word.
export const POSSIBLE_DECISIONS = {
  SUBMITTED: ['START_REVIEW', 'REJECT'],
  UNDER_REVIEW: ['PUBLISH', 'REJECT'],
  PUBLISHED: ['TAKE_DOWN'],
  REJECTED: ['REOPEN'],
};

export const formatDate = (date) =>
  new Date(date).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
