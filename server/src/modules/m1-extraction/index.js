const { mergeTargets } = require('../targets');
const { notApplicable } = require('../module-outcomes');
const { extractEntities, normaliseUrl } = require('./extract-entities');
const { RULES, findTextSignals } = require('./text-rules');

const LOW_OCR_CONFIDENCE = 60;
const MAX_TEXT = 20_000;

const NOTES = {
  LLM_NOT_USED: {
    ruleId: 'M1_AI_EXTRACTION_NOT_USED',
    points: 0,
    description: 'AI extraction was not used. Names and links were found with fixed rules only.',
  },
  LOW_CONFIDENCE: {
    ruleId: 'M1_SCREENSHOT_HARD_TO_READ',
    points: 0,
    description: 'The screenshot was hard to read, so parts of the message may be missing.',
  },
  UNREADABLE: {
    ruleId: 'M1_SCREENSHOT_UNREADABLE',
    points: 0,
    description: 'No text could be read from the screenshot, so the message was not checked.',
  },
};

// Turns the observations into a score. The same input always gives the same
// result, so the evaluation can repeat it on saved data.
function score({ checkedAt, hasText, source, ocrConfidence, llm, signals }) {
  const observations = { checkedAt, hasText, source, ocrConfidence, llm, signals };
  if (!hasText && source === 'TEXT') return notApplicable('M1', 'There was no text to check.');

  const evidence = RULES.flatMap((rule) => {
    const signal = signals.find(({ type }) => type === rule.type);
    if (!signal) return [];
    return [
      {
        ruleId: rule.id,
        points: rule.points,
        description: rule.description,
        ...(signal.phrase && { subject: signal.phrase }),
      },
    ];
  });
  const total = Math.min(
    100,
    evidence.reduce((sum, { points }) => sum + points, 0),
  );

  const isHardToRead = source === 'SCREENSHOT' && ocrConfidence < LOW_OCR_CONFIDENCE;
  if (!hasText) evidence.push(NOTES.UNREADABLE);
  else if (isHardToRead) evidence.push(NOTES.LOW_CONFIDENCE);
  if (hasText && llm !== 'USED') evidence.push(NOTES.LLM_NOT_USED);

  return {
    module: 'M1',
    status: !hasText || isHardToRead ? 'INCONCLUSIVE' : 'APPLIED',
    score: total,
    evidence,
    explanation:
      total > 0
        ? 'The wording matches patterns that are common in collaboration scams.'
        : 'No known scam wording was found. Well-written scams often look normal.',
    observations,
    checkedAt,
  };
}

// extractWithLlm may be null. The module then works with rules alone.
function createTextModule({ extractWithLlm, readScreenshot, logger, now = () => new Date() }) {
  async function collect({ message, senderEmail, screenshot }, { signal } = {}) {
    const checkedAt = now().toISOString();
    const source = screenshot ? 'SCREENSHOT' : 'TEXT';
    const ocr = screenshot ? await readScreenshot(Buffer.from(screenshot), { signal }) : null;
    const text = (ocr ? ocr.text : (message ?? '')).slice(0, MAX_TEXT);

    const { targets, amounts } = extractEntities(text, { senderEmail });
    const signals = text ? findTextSignals(text) : [];

    let llm = 'NOT_CONFIGURED';
    let llmTargets = {};
    if (extractWithLlm && text) {
      try {
        const found = await extractWithLlm(text, { signal });
        llm = 'USED';
        llmTargets = {
          brands: found.brands,
          agencies: found.agencies,
          senders: found.emails.map((email) => email.toLowerCase()),
          urls: found.urls.map(normaliseUrl).filter(Boolean),
          attachmentNames: found.attachmentNames,
        };
        // The LLM can add a finding, but never remove one.
        for (const { type, quote } of found.signals) {
          if (!signals.some((known) => known.type === type)) {
            signals.push({ type, phrase: quote.slice(0, 120), source: 'LLM' });
          }
        }
      } catch (error) {
        logger.warn({ err: error }, 'AI extraction failed, continuing with rules');
        llm = 'FAILED';
      }
    }

    return {
      checkedAt,
      hasText: text.length > 0,
      source,
      ocrConfidence: ocr?.confidence ?? null,
      llm,
      amounts,
      signals,
      targets: mergeTargets(targets, llmTargets),
    };
  }

  return { id: 'M1', timeoutMs: 60_000, collect, score };
}

module.exports = { createTextModule, scoreText: score };
