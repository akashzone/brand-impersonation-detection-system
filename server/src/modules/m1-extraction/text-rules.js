// The rules and points of proposal Table 4.6.
const RULES = [
  {
    id: 'M1_PAYMENT_REQUEST',
    type: 'PAYMENT_REQUEST',
    points: 30,
    description: 'The message asks you to pay a fee, deposit or other charge.',
    patterns: [
      /\b(?:registration|security|shipping|delivery|processing|verification|activation|onboarding|joining|enrol?lment|customs|courier|refundable|upfront|token)\s+(?:and\s+\w+\s+)?(?:fees?|deposits?|charges?|payments?|amounts?|costs?)\b/i,
      // Not "we pay Rs 25,000": there the creator receives the money.
      /(?<!\b(?:we|(?:we|brand|client|company)(?:'ll|’ll| will| can| would| also)|happy to|ready to)\s)\b(?:pay|send|transfer|deposit)\s+(?:us\s+)?(?:a|an|the|just|only|your)?\s*(?:small|one-time|nominal|minimal|refundable|initial)?\s*(?:fees?|deposits?|charges?|(?:₹|\$|€|£|rs\.?\s?|inr\s?|usd\s?)\s?\d)/i,
      /\byou(?:'ll| will)?\s+(?:need|have|are required)\s+to\s+(?:pay|deposit|transfer)\b/i,
      /\b(?:cover|bear)\s+(?:the\s+)?(?:shipping|delivery|courier|customs)\b/i,
    ],
  },
  {
    id: 'M1_SENSITIVE_INFORMATION',
    type: 'SENSITIVE_INFORMATION',
    points: 25,
    description: 'The message asks for a login, one-time code, identity document or bank details.',
    patterns: [
      /\b(?:share|send|provide|enter|give|confirm|submit|need|require|reply with|tell)\b[^.!?\n]{0,60}\b(?:passwords?|otp|one[- ]time (?:code|password)|verification code|login (?:details|credentials)|log-?in|cvv|pin (?:code|number)|aadhaa?r|pan card|passport|bank (?:account|details)|account number|card (?:number|details)|upi pin)\b/i,
      /\b(?:log ?in|sign ?in)\s+(?:with|using|to)\s+your\s+(?:instagram|facebook|google|gmail|youtube|account)\b/i,
    ],
  },
  {
    id: 'M1_URGENCY',
    type: 'URGENCY',
    points: 15,
    description: 'The message puts you under time pressure.',
    patterns: [
      /\b(?:urgent(?:ly)?|immediately|asap|right away|act (?:now|fast)|hurry|last chance|final (?:reminder|notice))\b/i,
      /\b(?:within|in the next)\s+(?:the next\s+)?(?:\d{1,2}|one|two|three|six|twelve|twenty[- ]four|a few)\s*(?:hours?|hrs?|minutes?|mins?)\b/i,
      /\b(?:only|just)\s+(?:\d{1,2}|a few|one|two|three|limited)\s+(?:slots?|spots?|seats?|places?)\b/i,
      /\b(?:offer|deal|slot|link|invitation)\s+(?:expires?|ends?|closes?)\s+(?:today|tonight|soon|in)\b/i,
      /\blimited\s+(?:slots?|spots?|seats?|time)\b/i,
    ],
  },
  {
    id: 'M1_OPEN_OR_INSTALL',
    type: 'OPEN_OR_INSTALL',
    points: 15,
    description: 'The message asks you to open a form, download a file or install software.',
    patterns: [
      /\b(?:download|install|unzip|extract|run)\b[^.!?\n]{0,60}\b(?:contract|agreement|media ?kit|brief|file|attachment|app|application|software|tool|document|folder|archive|link|catalogue?)\b/i,
      /\b(?:download|open|install|unzip|extract|run)\b[^!?\n]{0,60}\.(?:zip|rar|7z|exe|msi|apk|docm?|docx|xlsm|pdf|iso)\b/i,
      /\b(?:fill|complete|open|submit)\b[^.!?\n]{0,40}\b(?:form|attachment|attached|document|file)\b/i,
      /\b(?:click|tap)\s+(?:on\s+)?(?:the|this|our|below|here)\b/i,
    ],
  },
  {
    id: 'M1_OFF_PLATFORM',
    type: 'OFF_PLATFORM',
    points: 10,
    description: 'The message asks you to continue on another chat application.',
    patterns: [
      /\b(?:contact|message|text|reach|ping|dm|add|join|continue|chat|connect|talk|write)\b[^.!?\n]{0,50}\b(?:whats ?app|telegram|signal|wechat|discord|skype|viber)\b/i,
      /\b(?:whats ?app|telegram)\s+(?:me|us|number|no\.?|at|on|:)/i,
      /\b(?:wa\.me|t\.me)\//i,
    ],
  },
];

const VAGUE_OFFER = {
  id: 'M1_VAGUE_OFFER',
  type: 'VAGUE_OFFER',
  points: 10,
  description: 'The offer names no product, deliverables or usage rights.',
};

const IS_OFFER =
  /\b(?:collab\w*|partner(?:ship)?|sponsor\w*|ambassador|promot(?:e|ion|ional)|campaign|brand deal|influencer|paid (?:post|promotion))\b/i;
const HAS_SPECIFICS =
  /\b(?:reels?|stor(?:y|ies)|carousels?|posts?|videos?|shorts|deliverables?|usage rights?|whitelisting|exclusivity|unboxing|tutorial|launch of|new (?:collection|range|product|line)|(?:shoe|serum|protein|cream|shirt|watch|phone|lipstick|sunscreen|snack|drink)s?)\b/i;

// "We never ask for a registration fee" is not a request.
const NEGATION =
  /\b(?:no|not|never|without|zero|don't|do not|won't|will not|isn't|free of)\b[^.!?,;\n]{0,30}$/i;

const PHRASE_LIMIT = 120;

function findPhrase(text, patterns) {
  for (const pattern of patterns) {
    for (const match of text.matchAll(new RegExp(pattern.source, 'gi'))) {
      if (!NEGATION.test(text.slice(Math.max(0, match.index - 45), match.index))) {
        return match[0].replace(/\s+/g, ' ').trim().slice(0, PHRASE_LIMIT);
      }
    }
  }
  return null;
}

// Returns the rules that match, each with the words that triggered it.
function findTextSignals(text) {
  const signals = RULES.flatMap(({ type, patterns }) => {
    const phrase = findPhrase(text, patterns);
    return phrase ? [{ type, phrase, source: 'RULE' }] : [];
  });
  if (IS_OFFER.test(text) && !HAS_SPECIFICS.test(text)) {
    signals.push({ type: VAGUE_OFFER.type, phrase: null, source: 'RULE' });
  }
  return signals;
}

module.exports = { RULES: [...RULES, VAGUE_OFFER], findTextSignals };
