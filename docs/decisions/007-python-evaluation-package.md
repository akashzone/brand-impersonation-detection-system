# ADR-007: Python for the evaluation harness only

**Status:** Accepted, 2026-12-23 (D5)

## Context

The evaluation needs stratified cross-validation, AUC, bootstrap and Wilson intervals, and McNemar's test. Python has mature libraries for these. Writing them ourselves in JavaScript would risk errors in the research results.

## Decision

Create an `evaluation/` package in Python in Phase 11. It reads exported observation snapshots and labels. It never runs as part of the application.

## Consequences

- The project gains a second language, limited to research code.
- The scoring formula and tiers will exist in both JavaScript and Python. A shared set of test cases must prove that both give identical results.
