const { z } = require('zod');

const type = z.enum(['DOMAIN', 'EMAIL', 'HANDLE', 'NAME']);
const value = z.string().trim().min(2).max(255);
const text = (max) => z.string().trim().min(10, 'must have at least 10 characters').max(max);
const note = z.string().trim().min(3, 'must have at least 3 characters').max(1_000);

const communityReport = z.strictObject({
  type,
  value,
  category: z.enum(['FITNESS', 'SKINCARE', 'FOOD', 'APPAREL', 'ALL']),
  description: text(1_000),
  evidence: text(3_000),
});

const entityQuery = z.strictObject({ type, value });

const correction = z.strictObject({
  type,
  value,
  explanation: text(2_000),
  contact: z.preprocess((email) => email || undefined, z.email().max(254).optional()),
});

const signIn = z.strictObject({
  username: z.string().trim().toLowerCase().min(1).max(50),
  // Hashing a very long password on purpose would keep the server busy.
  password: z.string().min(1).max(200),
});

const reportList = z.strictObject({
  status: z.enum(['SUBMITTED', 'UNDER_REVIEW', 'PUBLISHED', 'REJECTED']).default('SUBMITTED'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

const decision = z.discriminatedUnion('decision', [
  z.strictObject({
    decision: z.literal('PUBLISH'),
    note,
    publicSummary: text(500),
    isIndependent: z.boolean(),
  }),
  z.strictObject({
    decision: z.enum(['START_REVIEW', 'REJECT', 'TAKE_DOWN', 'REOPEN']),
    note,
  }),
]);

const resolution = z.strictObject({ resolution: note });

module.exports = {
  communityReport,
  correction,
  decision,
  entityQuery,
  reportList,
  resolution,
  signIn,
};
