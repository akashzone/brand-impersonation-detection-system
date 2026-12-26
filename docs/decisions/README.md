# Architecture decision records

An architecture decision record (ADR) is a short note that says what we decided, why, and what it costs us. If a decision changes, we add a new ADR that replaces the old one instead of rewriting history.

ADR-001 to ADR-013 were approved by the developer on 2026-12-23 as part of the kickoff plan. Later ones carry their own date. The IDs in the "Plan ref" column point back to that plan.

| ADR | Decision | Plan ref | Differs from |
|---|---|---|---|
| [001](001-express-modular-monolith.md) | Express API and worker in one codebase | – | Proposal (indicative Python service) |
| [002](002-separate-collect-and-score.md) | Every module separates collecting from scoring | C1 | – |
| [003](003-moderator-authentication.md) | Seeded moderator accounts, no public accounts | D1 | `CLAUDE.md` §8 |
| [004](004-attachment-sources.md) | No upload of suspicious files | D2 | – |
| [005](005-data-retention.md) | Retention periods | D3 | Proposal §4.2.3 |
| [006](006-sandbox-container-model.md) | Long-running sandbox container, recycled | D4 | Proposal §4.3.4, `CLAUDE.md` §6 |
| [007](007-python-evaluation-package.md) | Python for the evaluation harness only | D5 | `CLAUDE.md` §4 (adds a language) |
| [008](008-roadmap-order.md) | Scoring and pipeline first, M5 before M4 | D6 | Original `CLAUDE.md` §12 |
| [009](009-test-runners.md) | Jest for the server, Vitest for the client | D6 | – |
| [010](010-community-matching.md) | Categories are labels; moderators confirm independence | D7, C13 | – |
| [011](011-scoring-clarifications.md) | Rounding, completeness flag, statuses | C8, C9, C11 | – |
| [012](012-untrusted-llm-extraction.md) | Rules first, LLM output is checked | C15, C19 | – |
| [013](013-external-requests-and-pipeline-order.md) | Who may contact what, and in which order | C5, C6, C20 | Proposal §4.2.3 (order only) |
| [014](014-prisma-7.md) | Prisma 7, pinned to an exact version | – | – |
| [015](015-module-result-contract.md) | What a module result may contain | – | – |
| [016](016-community-escalation-details.md) | Community escalation with many matches or a failed lookup | – | – |
| [017](017-completeness-includes-community.md) | A failed community lookup makes the analysis incomplete | – | – |
| [018](018-domain-rule-details.md) | Details of the domain rules | – | – |
| [019](019-sandbox-restarts-after-each-job.md) | The sandbox container restarts after every job | A fresh container for each job (§4.3.4) | §6: disposable containers |
| [020](020-wording-of-unverified.md) | Wording of a low score that is not zero | "No indicators found" for every Unverified result | – |
| [021](021-evaluation-design.md) | Details of the evaluation | – | – |
| [022](022-gemini-model-and-limits.md) | Gemini model, time limits and signal definitions | – | – |

"Differs from" entries must also be reported as deviations in the final research report.
