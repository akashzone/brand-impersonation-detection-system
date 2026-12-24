const { setTimeout: sleep } = require('node:timers/promises');
const { z } = require('zod');

const MAX_ANSWER_BYTES = 8 * 1024 * 1024;
const RETRY_MS = 1_000;

const address = z.string().max(2_048);
const shortText = z.string().max(300);

const visit = z.object({
  outcome: z.enum(['LOADED', 'DOWNLOAD', 'BLOCKED', 'UNREACHABLE']),
  status: z.number().int().min(0).max(999).nullable(),
  addresses: z.array(address).max(20),
  finalUrl: z
    .url({ protocol: /^https?$/ })
    .max(2_048)
    .nullable(),
  content: z
    .object({
      title: shortText,
      siteName: shortText,
      logos: z.array(shortText).max(40),
      headings: z.array(shortText).max(5),
      hasPasswordField: z.boolean(),
      hasOtpField: z.boolean(),
      hasChallenge: z.boolean(),
      textLength: z.number().int().min(0),
      imageCount: z.number().int().min(0),
    })
    .nullable(),
  downloads: z
    .array(
      z.object({
        name: z.string().max(200),
        url: address,
        sha256: z
          .string()
          .regex(/^[0-9a-f]{64}$/)
          .nullable(),
        size: z.number().int().min(0).nullable(),
        kind: z.enum(['executable', 'archive']).nullable(),
      }),
    )
    .max(3),
  screenshot: z.base64().nullable(),
});

const answerSchema = z.object({
  pages: z.array(z.object({ url: address, computer: visit, phone: visit })).max(3),
});

async function readLimited(response) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > MAX_ANSWER_BYTES) throw new Error('The answer of the sandbox is too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

// Asks the sandbox to open links. A page could have taken over the sandbox, so
// its answer is checked like any other input from outside.
function createSandboxClient({ url, fetch = globalThis.fetch, retryMs = RETRY_MS }) {
  return async function openPages(urls, { signal } = {}) {
    for (;;) {
      signal?.throwIfAborted();
      const response = await fetch(new URL('/open', url), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls }),
        redirect: 'error',
        signal,
      }).catch((error) => {
        // Refused means that the containers don't run at all.
        if (signal?.aborted || error.cause?.code === 'ECONNREFUSED') throw error;
        return null;
      });

      if (response?.ok) {
        const answer = answerSchema.safeParse(JSON.parse(await readLimited(response)));
        if (!answer.success) throw new Error('The answer of the sandbox has the wrong format');
        return answer.data.pages;
      }
      if (response && response.status !== 503) {
        throw new Error(`The sandbox answered with status ${response.status}`);
      }
      // It is busy or starting again, which it does after every job.
      await sleep(retryMs, undefined, { signal });
    }
  };
}

module.exports = { createSandboxClient };
