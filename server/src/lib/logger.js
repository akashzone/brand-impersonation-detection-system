const pino = require('pino');

// Values stored under these names are replaced before a log line is written.
// This is a safety net, not permission to log them: it only knows these exact
// names, and it can't find private text inside an ordinary log message.
const SENSITIVE_NAMES = [
  'password',
  'secret',
  'token',
  'apiKey',
  'authorization',
  'cookie',
  'email',
  'senderEmail',
  'text',
  'messageText',
  'body',
];

// Cover each name at the top level and up to two objects deep. Pino has no
// "at any depth" option.
const REDACTED_PATHS = SENSITIVE_NAMES.flatMap((name) => [name, `*.${name}`, `*.*.${name}`]);

const MAX_CAUSES = 3;

// Libraries attach extra data to errors: a failed API call can carry our API
// key, and a JSON error the visitor's text. So we copy only the fields we need.
function serializeError(error, causesLeft = MAX_CAUSES) {
  if (typeof error?.message !== 'string') {
    return { type: typeof error, message: 'A value that is not an Error was thrown' };
  }

  const { name, message, code, stack, cause } = error;
  const result = { type: name, message, code, stack };
  if (cause !== undefined && causesLeft > 0) {
    result.cause = serializeError(cause, causesLeft - 1);
  }
  return result;
}

// Writes one JSON object per line to standard output. Tests pass their own
// destination so they can read what was written.
function createLogger({ level }, destination = pino.destination(1)) {
  return pino(
    {
      level,
      base: null, // Leave out the process ID and computer name.
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) }, // "info" instead of 30
      serializers: { err: (error) => serializeError(error) },
      redact: { paths: REDACTED_PATHS, censor: '[hidden]' },
    },
    destination,
  );
}

module.exports = { createLogger };
