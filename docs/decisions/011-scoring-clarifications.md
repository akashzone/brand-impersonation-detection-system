# ADR-011: Rounding, completeness flag and statuses

**Status:** Accepted, 2026-12-23

## Context

The proposal leaves three details open:

- The text says to round and then choose the tier, but the pseudocode chooses the tier from the unrounded score. A score of 33.4 gets a different tier in each version.
- A module that couldn't run contributes 0, the same number as a module that found nothing.
- `CLAUDE.md` adds a FAILED status, and the proposal also mentions "unreachable".

## Decision

1. **Round half up to a whole number, then choose the tier.** So 33.4 is UNVERIFIED and 33.5 is CAUTION.
2. **Add a completeness flag.** If any weighted module is UNAVAILABLE, FAILED or INCONCLUSIVE, the report shows "Incomplete analysis" beside the tier. The score doesn't change.
3. **Use five statuses:** APPLIED, NOT_APPLICABLE, UNAVAILABLE, INCONCLUSIVE and FAILED. An unreachable page is INCONCLUSIVE, with evidence saying why.
4. **Weights are never renormalised**, as the proposal requires.

## Consequences

- A failed VirusTotal check can't look like a clean result.
- JavaScript floating-point results need care at the boundaries, so tests cover 33, 33.4, 33.5, 66, 66.4 and 66.5.
- The fixed weights limit which tiers some messages can reach. See [known scoring limits](../architecture.md#known-scoring-limits).
