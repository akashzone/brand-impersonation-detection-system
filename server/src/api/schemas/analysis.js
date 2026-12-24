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

const reportId = z.strictObject({ id: z.uuid('must be a report ID') });

module.exports = { MESSAGE_LIMIT, reportId, senderEmail, submitMessage };
