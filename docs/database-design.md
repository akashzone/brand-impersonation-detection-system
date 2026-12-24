# Database design

The tables are defined in [schema.prisma](../server/prisma/schema.prisma). Changes are recorded as migration files in `server/prisma/migrations`.

| Table | Holds | Deleted |
|---|---|---|
| `AnalysisReport` | Status, score, tier and community result of one analysis | 24 hours after submission, or when its last share link expires |
| `TemporaryInput` | The submitted message, sender and screenshot | As soon as the analysis ends |
| `ModuleResult` | One row for each of M1 to M4 in a report | With the report |
| `EvidenceItem` | The findings behind a module's points | With the module result |
| `CommunityEntity` | A reported domain, email address, handle or name in standard form | – |
| `CommunityReport` | One visitor's report, its status and the moderator's public summary | – |
| `ModerationReview` | The decision log: who decided what and why | With the report |
| `CorrectionRequest` | A request to correct a published record; the contact is removed when it is resolved | – |
| `Moderator`, `ModeratorSession` | Accounts made by a script, and hashed session tokens | Sessions after 8 hours |
| `ReportShareLink` | The hash and end date of a share link | When it expires, after at most 7 days |
| `PageScreenshot` | Pictures of the pages that the sandbox opened | With the report |
| `AuditLog` | What happened and when, without message content | After 180 days; to be agreed with the guide |

## Choices worth knowing

- **Report IDs are random.** There are no accounts, so anyone who knows an ID can read that report.
- **The message has its own table.** Deleting it can't damage the report, and no report query can return it by accident.
- **Results are saved and the message is deleted in one transaction**, so both happen or neither does.
- **Observations are stored but never returned by the API.** They let the evaluation calculate a score again later.
- **Database tests use a separate database**, `impersonation_test`, which the tests create themselves.
