# ADR-005: Retention periods

**Status:** Accepted, 2026-12-23 (D3). The periods are provisional until confirmed with the project guide.

## Context

The proposal calls the tool stateless and keeps only the snapshot behind a share link. `CLAUDE.md` stores reports and evidence in PostgreSQL. A background job also needs somewhere to save its result until the user reads it.

## Decision

| Data | Kept for |
|---|---|
| Uploaded screenshot | Deleted when the job ends, whether it succeeds or fails |
| Raw message text | Deleted when the job ends |
| Unshared report | 24 hours |
| Shared report snapshot | Until the link expires. A link works for 7 days at most, and no report is kept longer than 8 days, however many links are made |
| Audit log | No message content; period to be agreed with the guide |

The periods are configuration values, and a scheduled job enforces them.

## Consequences

- The 24-hour window for unshared reports is a small deviation from the proposal.
- With no accounts, anyone who has a report ID can read that report, so IDs must be random and unguessable.
- Queue jobs should carry only a report ID, so message text isn't left behind in Redis.
- Research data follows its own consent form and retention date. Evaluation snapshots are exported to a separate encrypted store and never depend on these periods.
