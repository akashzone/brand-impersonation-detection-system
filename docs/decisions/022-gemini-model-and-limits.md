# ADR-022: Gemini model, time limits and signal definitions

**Status:** Accepted, 2026-12-26

## Context

The first test with a real key showed three problems that the simulated answers had hidden:

- `gemini-flash-latest` and the larger models often did not answer a free key at all. The AI extraction then used up the time of the whole text check.
- "Latest" changes without notice, so evaluation results could not be repeated.
- The model called an email address "continue on another chat application", and any link "open or install". Each adds points.

## Decision

1. Use the exact version `gemini-3.5-flash-lite` by default. `GEMINI_MODEL` can change it.
2. Each request may take 15 seconds. An overloaded or silent model is asked once more. After that, the fixed rules work alone, and the report says so.
3. The instructions define each signal exactly.
4. The evaluation does not save a message whose AI extraction failed.

## Consequences

- Google will retire this version one day. Then choose a new one, and take new snapshots before comparing results.
- The model can still mark a phrase too generously. It can only add points for phrases that are really in the message.
