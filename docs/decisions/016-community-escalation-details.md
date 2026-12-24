# ADR-016: Community escalation when matches are many or the lookup fails

**Status:** Accepted, 2026-12-24

## Context

The proposal raises the tier by one level for a published match, and sets it to HIGH_RISK for three or more independent reports about an entity (§4.3.3). It leaves two cases open:

- One message can match several entities, such as a sender's email address and its domain.
- The community lookup itself can fail.

## Decision

1. **Use the entity with the most reports, and don't add entities together.** One report often names both an email address and its domain. Adding them would count that report twice.
2. **Raise by one level at most, however many entities match**, unless one of them has three or more reports.
3. **A failed lookup leaves the tier unchanged and is reported as "not checked".** It is never reported as "no community record".

## Consequences

- Three different entities with one report each raise the tier by one level, not to HIGH_RISK. This is the cautious choice, because a false report can harm a real business.
- A database failure can hide a match, so the report has to show that the lookup is missing. The next task decides whether this also counts as an "Incomplete analysis", which [ADR-011](011-scoring-clarifications.md) defines only for the four weighted modules.
- The threshold of three is a provisional value from the proposal and is a constant in the code.
