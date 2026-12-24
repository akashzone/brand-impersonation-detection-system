# ADR-021: Details of the evaluation

**Status:** Accepted, 2026-12-24

## Context

The proposal defines the baselines, the tuning and the measures, but leaves some details open. They must be fixed before the data is collected, or they could be chosen to look good.

## Decision

1. **Snapshots come from a separate program** and not from saved reports, which are deleted after 24 hours. It runs the same pipeline as the application.
2. **Labels and texts are frozen** with the first snapshot. The program refuses changed ones.
3. **B1** is Gemini with the message text only, which returns a likelihood from 0 to 100. It exists only in the evaluation. The application's LLM still never judges risk.
4. **B2** flags a message if Safe Browsing or any VirusTotal engine lists a link or file.
5. **B3** counts four conditions: a reputation hit, a domain younger than 90 days, a login form on an unverified domain, and a payment request. It is reported twice: flagged from one condition, and with the threshold matched to the false-positive rate of B4.
6. **Folds** keep the share of each scam category, or only of scam and genuine if a category is too small. Messages of one campaign stay together.
7. **Intervals** use the number of messages, not messages times repetitions. McNemar's test uses the decision that most repetitions gave.
8. **If no weights keep the false-positive cap** in a training part, those with the lowest rate are used, and the report says how often this happened.
9. **The cap has no default value.** It must be given each time, because it is agreed with the guide.

## Consequences

- Without API keys, B1 and most of B2 can't be measured, and the snapshots would have to be taken again.
- `shared/scoring-cases.json` is checked by both the JavaScript and the Python tests, as ADR-007 requires.
