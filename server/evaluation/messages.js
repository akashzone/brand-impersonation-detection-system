const { createHash } = require('node:crypto');
const { z } = require('zod');

const LABELS = [
  'GENUINE',
  'ADVANCE_FEE',
  'CREDENTIAL_PHISHING',
  'MALWARE',
  'IMPERSONATION',
  // The truth could not be established. Counted, but never analysed.
  'EXCLUDED',
];

const messageSchema = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,50}$/),
  text: z.string().trim().min(1).max(20_000),
  senderEmail: z.email().optional(),
  label: z.enum(LABELS),
  secondLabel: z.enum(LABELS).optional(),
  origin: z.enum(['REAL', 'SYNTHETIC']),
  // Messages of the same scammer share a campaign, so that they never end up
  // in the training and the test part at the same time.
  campaign: z.string().min(1).max(50).optional(),
});

// Reads one JSON object per line. Errors name the line but not its content,
// because messages are private.
function parseMessages(text) {
  const messages = text
    .split(/\r?\n/)
    .map((line, index) => ({ line, number: index + 1 }))
    .filter(({ line }) => line.trim())
    .map(({ line, number }) => {
      let value;
      try {
        value = JSON.parse(line);
      } catch {
        throw new Error(`Line ${number} is not valid JSON`);
      }
      const parsed = messageSchema.safeParse(value);
      if (!parsed.success) {
        const fields = parsed.error.issues.map((issue) => issue.path.join('.') || issue.code);
        throw new Error(`Line ${number} has a problem with: ${[...new Set(fields)].join(', ')}`);
      }
      return parsed.data;
    });

  const ids = messages.map(({ id }) => id);
  const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
  if (repeated) throw new Error(`The id ${repeated} is used more than once`);
  return messages;
}

// Shows later whether a text was changed after it had been analysed.
const fingerprint = ({ text, senderEmail = '' }) =>
  createHash('sha256').update(`${senderEmail}\n${text}`).digest('hex');

module.exports = { LABELS, fingerprint, parseMessages };
