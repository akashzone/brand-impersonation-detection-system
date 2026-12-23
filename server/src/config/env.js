const { z } = require('zod');

const PORT_MESSAGE = 'must be a whole number from 1 to 65535';

// Environment variables are always text. Zod's automatic number conversion
// would turn an empty value into 0, so we accept digits only and then convert.
const portSchema = z
  .string()
  .regex(/^\d+$/, PORT_MESSAGE)
  .transform(Number)
  .refine((port) => port >= 1 && port <= 65535, PORT_MESSAGE);

const envSchema = z.object({
  // If this is forgotten, we get the strict production behaviour, not the
  // development behaviour that shows internal details.
  NODE_ENV: z
    .enum(['development', 'test', 'production'], 'must be development, test or production')
    .default('production'),

  // 127.0.0.1 accepts connections from this computer only.
  HOST: z.string().trim().min(1, 'must not be empty').default('127.0.0.1'),

  PORT: portSchema.default(3000),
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

module.exports = { loadEnv };
