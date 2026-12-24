# Architecture

This document describes the planned design. So far, only the basic API, its error responses, its request protections and its health check have been built. The reasons behind each choice are in the [decision records](decisions/README.md).

## Overview

```mermaid
flowchart TD
    B[Browser: React app] -->|submit, then poll| API[API process: Express]
    API -->|report record| DB[(PostgreSQL)]
    API -->|job with report ID| Q[(Redis queue)]
    Q --> W[Worker process]
    W --> DB
    W -->|fixed services only| EXT[Gemini, VirusTotal, Safe Browsing, RDAP]
    W -->|narrow internal interface| S[Sandbox: Playwright]
    S --> P[Egress proxy: blocks internal addresses]
    P --> NET((Internet))
```

| Part | Job | Must never |
|---|---|---|
| React app | Collect input, show progress and reports | Hold API keys or calculate the score |
| API process | Validate requests, save reports, queue jobs | Run slow analysis or open submitted URLs |
| Worker process | Run the modules, score, save results | Open submitted URLs or control Docker |
| Sandbox | Open suspicious pages in isolation | Hold secrets, or reach PostgreSQL or Redis |
| Egress proxy | Allow only public internet addresses | Forward traffic to internal addresses |

## What happens to a message

1. The API validates the input, creates a report and answers `202 Accepted` with a report ID.
2. The worker picks up the job. M1 extracts names, links, senders and filenames, and scores the text.
3. M2, M3, M4 and M5 run in parallel on what M1 found.
4. If M4 found new final domains or downloaded files, M2, M3 and M5 check those too.
5. The scoring engine calculates the score, chooses the tier and then applies any community escalation.
6. The worker saves the report and deletes the screenshot and raw message.
7. The browser, which has been polling, shows the report.

If one module fails, the others still finish. The report then shows "Incomplete analysis" and lists the checks that are missing. This includes the community lookup ([ADR-017](decisions/017-completeness-includes-community.md)).

## Error responses

Every error has the same JSON format:

```json
{ "error": { "code": "NOT_FOUND", "message": "This address does not exist." } }
```

`code` is a fixed name for the frontend to check. `message` is for people to read. If something unexpected fails, the visitor sees only a general message, and the details go to the server log.

## Health check

`GET /api/health` asks PostgreSQL and Redis for a trivial answer and waits at most 2 seconds. It returns 200 if both answer and 503 if either doesn't:

```json
{ "status": "unavailable", "services": { "database": "up", "redis": "down" } }
```

The API starts even if a service is down, and reconnects by itself when the service returns.

## Detection modules

Each module separates collecting facts from scoring them ([ADR-002](decisions/002-separate-collect-and-score.md)):

```
collect(input)       → observations   network or file work, timestamped
score(observations)  → module result  pure calculation, repeatable
```

A module result contains the module name, score, status, evidence, explanation, observations and timestamp. The format is checked in code, so a faulty result is refused instead of changing a score ([ADR-015](decisions/015-module-result-contract.md)).

| Status | Meaning | Score |
|---|---|---|
| APPLIED | The module checked everything it had to | 0–100 |
| INCONCLUSIVE | It checked only part, or the answer isn't reliable | 0–100, from what it did find |
| NOT_APPLICABLE | There was nothing to check, such as no link | None |
| UNAVAILABLE | A service was down or its quota was used up, so nothing was checked | None |
| FAILED | An unexpected error occurred | None |

## Scoring

```
risk = 0.35 × M2 + 0.30 × M3 + 0.20 × M4 + 0.15 × M1
```

1. Calculate the weighted score. A module without a score counts as 0, and weights never change.
2. Round half up to a whole number, so 33.5 becomes 34.
3. Choose the tier: 0–33 UNVERIFIED, 34–66 CAUTION, 67–100 HIGH_RISK.
4. Apply community escalation. One published match raises the tier by one level. Three or more independent reports set it to HIGH_RISK. Escalation never lowers a tier or changes the number. If several entities match, the one with the most reports counts ([ADR-016](decisions/016-community-escalation-details.md)).

Weights are whole percentages, and the total is added up in hundredths of a point. With ordinary decimals, a total of exactly 33.5 can come out as 33.49999999999999 and get the wrong tier. The Python evaluation must calculate the same way. It also can't use Python's `round()`, which turns 66.5 into 66 instead of 67.

The scoring code doesn't use Express, the database or the network, so the evaluation can replay it on saved results.

### Domain score

M3 has two findings for each domain: how new it is and how much it looks like a real brand. They are combined for each domain separately, and the highest domain counts:

```
domain score = min(100, max(age, spoofing) + 10 if both are 50 or more)
```

An old domain never cancels out a spoofing finding.

### Known scoring limits

The fixed weights put a ceiling on some kinds of message. These follow directly from the formula, before any community escalation:

| Situation | Highest possible score | Highest possible tier |
|---|---|---|
| M2 scores 0, every other module scores 100 | 65 | CAUTION |
| Newly registered sender domain, no link or attachment | 45 | CAUTION |
| Free-mail sender (such as Gmail) claiming to be a brand, no link or attachment | 30 | UNVERIFIED |
| Text only, no sender or link | 15 | UNVERIFIED |

Two consequences matter:

- **A brand-new phishing site can't reach HIGH_RISK** unless M2 also scores something, for example because of a risky file type.
- **An advance-fee scam sent from a free-mail address without a link always stays UNVERIFIED.** Advance-fee scams are one of the project's dataset labels, so this will reduce measured recall.

We keep the proposal's formula. The proposal expects lower scores for messages without links (§4.3.2) and treats renormalising the weights as an evaluation question. The evaluation should measure both effects, and the interface should explain them.

## Planned folder structure

Folders are created only when their phase starts.

```
client/              React app (Phase 10)
server/
  prisma/            database schema and migrations
  src/
    app.js           Express app, without starting a server
    server.js        starts the API
    worker.js        starts the worker
    config/          validated environment settings
    api/             routes, controllers, middleware, schemas
    services/        business logic
    scoring/         formula, tiers, escalation (pure)
    modules/         m1-extraction … m5-community
    jobs/            queues and job processors
    lib/             errors, logger, URL and domain helpers
  tests/             unit, integration, security
compose.yaml         PostgreSQL and Redis for development
sandbox/             Playwright service and egress proxy (Phase 8)
shared/              brand list and constants, as JSON
evaluation/          Python research harness (Phase 11)
docs/
```

Files in `shared/` are JSON so that both the CommonJS server and the ES-module client can read them.
