# ADR-010: Categories are labels; moderators confirm independence

**Status:** Accepted, 2026-12-23 (D7). The duplicate-detection details are settled in Phase 7.

## Context

Community records have a category, but users don't choose one when they submit a message. Also, "three independent reports" is hard to verify without accounts, because one person can submit many times.

## Decision

- A category describes a record. It never affects whether a record matches.
- Two reports count as independent only when a moderator confirms it, for example from separate evidence and contacts.
- Automatic duplicate detection helps the moderator but doesn't decide.
- Only published records can affect a tier.

## Consequences

- A fitness-category record still warns a skincare creator about the same sender.
- Moderators have more work, and the quality of escalation depends on them. RQ4 measures this.
