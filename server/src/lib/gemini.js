const API = 'https://generativelanguage.googleapis.com/v1beta/models';
const ATTEMPTS = 2;
const ATTEMPT_MS = 15_000;

class OverloadedError extends Error {}

// Asks Gemini one question about a message and returns the parsed JSON answer.
// The caller must still check it. Gemini gets no tools.
//
// A busy model often answers late or not at all, so each attempt has its own
// time limit. Without it, waiting would use up the time of the whole check.
function createGeminiClient({ apiKey, model, fetch = globalThis.fetch, attemptMs = ATTEMPT_MS }) {
  async function ask({ instructions, text, responseSchema }, signal) {
    const response = await fetch(`${API}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      // The key goes in a header, because addresses end up in logs.
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: 'user', parts: [{ text: `<<<MESSAGE\n${text}\nMESSAGE>>>` }] }],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema,
        },
      }),
      redirect: 'error',
      signal,
    });
    if (!response.ok) {
      const Problem = response.status >= 500 ? OverloadedError : Error;
      throw new Problem(`Gemini answered with status ${response.status}`);
    }

    const body = await response.json();
    const answer = (body.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? '')
      .join('');
    try {
      return JSON.parse(answer);
    } catch {
      // JSON.parse would repeat the answer, which contains message content.
      throw new Error('Gemini did not answer with JSON');
    }
  }

  return async function askGemini(question, { signal } = {}) {
    for (let attempt = 1; ; attempt += 1) {
      const limit = AbortSignal.timeout(attemptMs);
      try {
        return await ask(question, signal ? AbortSignal.any([signal, limit]) : limit);
      } catch (error) {
        const canHelp = error instanceof OverloadedError || limit.aborted;
        if (!canHelp || signal?.aborted || attempt >= ATTEMPTS) throw error;
      }
    }
  };
}

module.exports = { createGeminiClient };
