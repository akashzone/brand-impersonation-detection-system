# ADR-015: What a module result may contain

**Status:** Accepted, 2026-12-24

## Context

[ADR-011](011-scoring-clarifications.md) defines five statuses but leaves two details open:

- A module that didn't run contributes 0. If its result also said 0, nobody could tell it apart from a module that found nothing.
- A module can be partly blocked. For example, Safe Browsing may flag a link while VirusTotal is down. Calling that UNAVAILABLE would throw away the finding, and calling it APPLIED would hide the missing check.

## Decision

1. **The status decides whether there is a score.** APPLIED and INCONCLUSIVE have one, from 0 to 100. NOT_APPLICABLE, UNAVAILABLE and FAILED have `null`. The scoring engine counts `null` as 0.
2. **A partial check is INCONCLUSIVE and keeps its points.** Its evidence must say what is missing. UNAVAILABLE means that nothing could be checked.
3. **Points need evidence.** A score above 0 needs at least one evidence item with points.
4. **Module scores are whole numbers**, because every rule in the proposal awards whole points.
5. **M5 has no module result.** It isn't part of the weighted formula, so it gets its own format.

`parseModuleResult` in `server/src/scoring/module-result.js` checks all of this.

## Consequences

- A failed check can't be stored or shown as a clean one.
- One missing service marks the report "Incomplete analysis", even if another service found a threat.
- The contract checks that points have evidence, but not that they add up. Modules combine points differently (M2 and M3 take a maximum, M1 and M4 add them), so each module's own tests must check that.
- The proposal gives 30 points when a domain's registration date is unavailable. Which status goes with that is decided in Phase 5.
