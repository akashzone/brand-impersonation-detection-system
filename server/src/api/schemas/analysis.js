const { z } = require('zod');

const MESSAGE_LIMIT = 20_000;

const senderEmail = z.email('must be an email address').max(254).optional();

const submitMessage = z.strictObject({
  message: z
    .string('is required')
    .trim()
    .min(1, 'must not be empty')
    .max(MESSAGE_LIMIT, `must be at most ${MESSAGE_LIMIT} characters`),
  senderEmail,
});

const submitScreenshot = z.strictObject({
  // A form sends an empty field as empty text.
  senderEmail: z.preprocess((value) => value || undefined, senderEmail),
});

const reportId = z.strictObject({ id: z.uuid('must be a report ID') });

const screenshotId = z.strictObject({ id: z.uuid(), screenshotId: z.uuid() });

// ADR-005 allows links of up to seven days.
const shareReport = z.strictObject({ days: z.number().int().min(1).max(7).default(1) });

const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'must be a complete link');
const sharedReport = z.strictObject({ token });
const sharedScreenshot = z.strictObject({ token, screenshotId: z.uuid() });

module.exports = {
  MESSAGE_LIMIT,
  reportId,
  screenshotId,
  shareReport,
  sharedReport,
  sharedScreenshot,
  submitMessage,
  submitScreenshot,
};
