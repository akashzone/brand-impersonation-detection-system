# ADR-008: Scoring and pipeline first, M5 before M4

**Status:** Accepted, 2026-12-23 (D6)

## Context

The original roadmap built the modules first, the scoring engine fifth and the background pipeline eighth. Every module depends on the result format, so problems would have appeared late.

## Decision

1. Build the module result contract and scoring engine in Phase 2.
2. Build the queue, worker and saved reports in Phase 3, with placeholder modules.
3. Add real modules one at a time: M1, M3, M2, M5, then M4.

M4 comes last because it is the riskiest module and needs full attention.

## Consequences

- There is a working end-to-end flow from Phase 3 onwards.
- Until M4 exists, nothing opens submitted URLs, so redirects can't be followed and reports must show M4 as unavailable.
- Consent, data collection and brand-list work run in parallel, starting now.

The full order is in the [roadmap](../implementation-roadmap.md).
