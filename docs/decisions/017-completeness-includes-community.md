# ADR-017: A failed community lookup makes the analysis incomplete

**Status:** Accepted, 2026-12-24. Extends [ADR-011](011-scoring-clarifications.md).

## Context

ADR-011 shows "Incomplete analysis" when one of the four weighted modules is UNAVAILABLE, FAILED or INCONCLUSIVE. It doesn't mention the community lookup (M5), which has no score but can raise the tier.

## Decision

A community lookup that is UNAVAILABLE or FAILED also makes the analysis incomplete. "No community record" is complete, because the lookup worked.

The result lists every check that is missing, not only that something is.

## Consequences

- A reader always learns that a published report might have been missed.
- The label appears a little more often than under ADR-011.
- The score and tier still don't change.
