const { z } = require('zod');

const PORT_MESSAGE = 'must be a whole number from 1 to 65535';

// Environment variables are always text. Zod's automatic number conversion
// would turn an empty value into 0, so we accept digits only and then convert.
const portSchema = z
  .string()
  .regex(/^\d+$/, PORT_MESSAGE)
  .transform(Number)
  .refine((port) => port >= 1 && port <= 65535, PORT_MESSAGE);

// Browsers send an origin as protocol, host and port only. An extra slash or
// path would never match, and CORS would fail in a way that is hard to trace.
function isWebOrigin(value) {
  return /^https?:/.test(value) && URL.canParse(value) && new URL(value).origin === value;
}

// Accepts an address that starts with one of the given protocols. The message
// must not repeat the address, because it can contain a password.
function serviceUrl(protocols, example) {
  const message = `must be set to an address such as ${example}`;
  return z
    .string(message)
    .refine((value) => URL.canParse(value) && protocols.includes(new URL(value).protocol), message);
}

// A key that may be missing. The module that needs it then says so in its result.
const optionalKey = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();

const envSchema = z.object({
  // If this is forgotten, we get the strict production behaviour, not the
  // development behaviour that shows internal details.
  NODE_ENV: z
    .enum(['development', 'test', 'production'], 'must be development, test or production')
    .default('production'),

  // 127.0.0.1 accepts connections from this computer only.
  HOST: z.string().trim().min(1, 'must not be empty').default('127.0.0.1'),

  PORT: portSchema.default(4300),

  // The address of our frontend. Port 5173 is what Vite uses by default.
  CLIENT_ORIGIN: z
    .string()
    .refine(isWebOrigin, 'must be a web address without a path, such as http://localhost:5173')
    .default('http://localhost:5173'),

  // These two have no default. A wrong guess would connect to nothing, or to
  // the wrong service.
  DATABASE_URL: serviceUrl(
    ['postgresql:', 'postgres:'],
    'postgresql://user:password@127.0.0.1:5433/name',
  ),
  REDIS_URL: serviceUrl(['redis:', 'rediss:'], 'redis://127.0.0.1:6380'),

  // Without this key, M1 uses its fixed rules only.
  GEMINI_API_KEY: optionalKey,
  // An exact version, so that results stay comparable. The larger models are
  // often overloaded for free keys.
  GEMINI_MODEL: z.string().trim().min(1, 'must not be empty').default('gemini-3.5-flash-lite'),

  // Without these keys, M2 reports its checks as not done.
  SAFE_BROWSING_API_KEY: optionalKey,
  VIRUSTOTAL_API_KEY: optionalKey,

  // Where the sandbox listens. If it isn't running, M4 reports that no link was opened.
  SANDBOX_URL: serviceUrl(['http:'], 'http://127.0.0.1:8090').default('http://127.0.0.1:8090'),

  // How long an unshared report is kept, and how long the audit log is.
  REPORT_RETENTION_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  AUDIT_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(180),

  // Turns visitor addresses into codes that can't be turned back.
  SOURCE_HASH_SECRET: optionalKey,
  // How many of our own proxies stand before the API. Only then may we believe
  // the visitor address that a proxy passes on.
  TRUSTED_PROXIES: z.coerce.number().int().min(0).max(5).default(0),

  // Messages less serious than this are not written. debug writes the most.
  LOG_LEVEL: z
    .enum(['debug', 'info', 'warn', 'error'], 'must be debug, info, warn or error')
    .default('info'),
});

// Checks the settings and returns them with the right types. Throws one error
// that lists every problem, so they can all be fixed in one go.
function loadEnv(source = process.env) {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    // Name the setting but never print its value: later settings are secrets.
    const problems = result.error.issues.map(
      (issue) => `  - ${issue.path.join('.')} ${issue.message}`,
    );
    throw new Error(`Invalid environment settings:\n${problems.join('\n')}`);
  }

  // Frozen, so no other code can change a setting while the app is running.
  return Object.freeze(result.data);
}

// Stops the program straight away if a setting is wrong, instead of failing later.
function loadEnvOrExit() {
  try {
    return loadEnv();
  } catch (error) {
    // Plain text, because the logger needs these settings before it can start.
    console.error(error.message);
    process.exit(1);
  }
}

module.exports = { loadEnv, loadEnvOrExit };
