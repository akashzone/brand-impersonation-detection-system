# ADR-002: Every module separates collecting from scoring

**Status:** Accepted, 2026-12-23

## Context

The evaluation tests 1,771 weight combinations inside repeated cross-validation, on "frozen snapshots" of module results (proposal §4.3.1 and §4.3.3). Domain age and reputation change daily and the APIs have quotas, so we can't call them again for each run.

## Decision

Each module has two parts:

- `collect(input)` does the network or file work and returns raw **observations** with timestamps. Example: `{ registeredAt: "2026-12-19", checkedAt: "2026-12-23" }`.
- `score(observations)` is a pure function that turns observations into a score and evidence. A pure function always gives the same output for the same input and touches nothing outside itself.

The observations are stored with the module result. `score` must use `checkedAt`, never the current time, or an old snapshot would score differently later.

## Consequences

- Evaluation can re-score saved data offline, for free and repeatably.
- Scoring can be unit-tested without mocks.
- Observations must hold enough detail to re-score, but not the raw message.
