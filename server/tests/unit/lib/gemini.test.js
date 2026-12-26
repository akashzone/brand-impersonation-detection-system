const { createGeminiClient } = require('../../../src/lib/gemini');

const ANSWER = {
  ok: true,
  json: async () => ({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] }),
};
const status = (code) => ({ ok: false, status: code });
// Never answers by itself, like an overloaded model.
const hang = (_url, { signal }) =>
  new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason));
  });

const ask = (fetch, options) =>
  createGeminiClient({ apiKey: 'k', model: 'm', fetch, attemptMs: 30 })({ text: 'x' }, options);

describe('Gemini client', () => {
  it.each([
    ['is overloaded', async () => status(503)],
    ['does not answer', hang],
  ])('tries again when the model %s', async (_name, first) => {
    const fetch = jest.fn(async () => ANSWER).mockImplementationOnce(first);

    await expect(ask(fetch)).resolves.toEqual({ a: 1 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('gives up after two attempts', async () => {
    const fetch = jest.fn(hang);

    await expect(ask(fetch)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([400, 403, 429])('does not repeat a request refused with %i', async (code) => {
    const fetch = jest.fn(async () => status(code));

    await expect(ask(fetch)).rejects.toThrow(`status ${code}`);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('stops at once when the whole check is stopped', async () => {
    const fetch = jest.fn(hang);

    await expect(ask(fetch, { signal: AbortSignal.timeout(5) })).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
