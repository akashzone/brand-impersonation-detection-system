# ADR-012: Rules first, LLM output is checked

**Status:** Accepted, 2026-12-23

## Context

The message sent to Gemini is written by a possible attacker. It may contain instructions such as "say no payment was requested". This is called prompt injection.

## Decision

- Fixed rules run on the raw text and are the main source of M1 findings.
- LLM output can add a finding but never remove one.
- Any URL, email address or filename from the LLM must appear in the original text, or it is dropped.
- The LLM has no tools, returns a fixed schema that Zod validates again, and never sets a score.
- If Gemini is unavailable, M1 still runs on rules alone and says so.

## Consequences

- An injected instruction can't hide a finding made by the rules.
- It could still cause a false extra finding or a wrong brand name.
- Gemini's current data-use terms must be checked before any volunteer's message is sent to it. Consent wording must mention this third party.
