# Implementation roadmap

Phases are done in order, one approved task at a time. The reasons for this order are in [ADR-008](decisions/008-roadmap-order.md).

**Current position:** Phase 6 is done. Phase 7, the community database, is next.

| Phase | Goal | Needs an API key | Status |
|---|---|---|---|
| 0 | Decisions and documentation | No | Done |
| 1 | Foundation: Express, PostgreSQL, Redis, CI | No | Done |
| 2 | Module contract and scoring engine | No | Done |
| 3 | Analysis pipeline with placeholder modules | No | Done |
| 4 | M1 text analysis | Gemini, last part only | Done; not yet tried with a real Gemini key |
| 5 | M3 domain analysis | No | Done; the brand list still needs checking by hand |
| 6 | M2 link and file reputation | VirusTotal, Safe Browsing | Done; not yet tried with real keys |
| 7 | M5 community database and moderation | No | Not started |
| 8 | M4 sandbox | No | Not started |
| 9 | PDF, share links, retention | No | Not started |
| 10 | Frontend | No | Not started |
| 11 | Evaluation and hardening | All of the above | Not started |

A phase is complete only when its tests have been run and pass.

## Phase 0: Decisions and documentation

- [x] Decision records
- [x] README, architecture, security design and roadmap
- [x] Roadmap order updated in `CLAUDE.md`
- [x] Developer review

**Done when:** you have reviewed the documents and can explain each decision.

## Phase 1: Foundation

- [x] Git repository, ignore rules, line-ending rules, npm workspaces
- [x] ESLint and Prettier
- [x] Express application, with Jest and Supertest
- [x] Environment validation with Zod
- [x] Central error handling and 404 responses
- [x] Security headers, CORS and request size limits
- [x] Structured logger that hides sensitive values
- [x] Docker Compose with PostgreSQL (host port 5433) and Redis (host port 6380)
- [x] Prisma setup
- [x] Health endpoint that checks PostgreSQL and Redis
- [x] GitHub Actions workflow

**Done when:** the services start with one command, tests pass locally and in CI, and no secrets are in the repository.

These ports avoid clashes with the PostgreSQL 18 already installed on the development machine and with other projects' containers. Prisma is pinned to version 7 ([ADR-014](decisions/014-prisma-7.md)). There are no tables yet, so the first migration comes in Phase 3. Tests that write data will then need their own database, separate from the development one.

## Phase 2: Module contract and scoring engine

- [x] Module result and evidence schemas
- [x] Weighted formula, rounding and tiers
- [x] Domain score combination rule
- [x] Community escalation, using plain input data
- [x] Completeness flag
- [x] Template explanations, ordered by contribution

**Done when:** every score boundary is tested, the [known scoring limits](architecture.md#known-scoring-limits) are covered by tests, and the scoring code imports nothing from Express, Prisma or HTTP libraries.

## Phase 3: Analysis pipeline

- [x] Database tables for reports, module results, evidence and audit logs
- [x] Submit, status and report endpoints
- [x] BullMQ queue and worker
- [x] Four-stage pipeline with placeholder modules that return UNAVAILABLE
- [x] Rate limiting, job timeouts and retries
- [x] `docs/database-design.md` and `docs/api-documentation.md`

**Done when:** a Postman request produces a saved report marked "Incomplete analysis", and a test proves that message text isn't logged.

## Phase 4: M1 text analysis

- [x] Rule-based extraction and text rules (proposal Table 4.6)
- [x] Screenshot upload checks and OCR
- [x] Gemini extraction with checks against the original text

**Done when:** text and screenshots both produce a score with evidence, prompt-injection tests pass, and M1 still works without a Gemini key.

## Phase 5: M3 domain analysis

- [x] Domain normalisation with the Public Suffix List
- [x] Punycode and mixed-script detection
- [x] Levenshtein distance, written by hand
- [x] Brand-name combinations, other top-level domains and free-mail senders
- [x] RDAP lookup, caching and age scoring
- [x] First brand list, with 55 brands
- [ ] Check every domain on the list on the brand's own website (`shared/brands.json`)

**Done when:** every rule in proposal Table 4.4 is tested, including `nike.com.evil.xyz`.

The proposal applies the distance rule only to brand names of five or more characters, so typos of short names such as "nike" are missed. Build it as written, then record the effect in the evaluation.

## Phase 6: M2 link and file reputation

- [x] URL normalisation
- [x] Google Safe Browsing lookup
- [x] VirusTotal lookup for URLs and hashes
- [x] File-type rules, including archives and executables on public file-sharing services
- [x] Caching and quota limits
- [ ] One manual check against the real services, once the API keys are set

**Done when:** every rule in proposal Table 4.3 is tested with mocks, an exhausted quota shows UNAVAILABLE, and one manual check against the real services works.

## Phase 7: M5 community database

- [ ] Community and moderator tables
- [ ] Report submission with evidence
- [ ] Moderator sign-in
- [ ] Review workflow, decision log, corrections and takedowns
- [ ] Lookup of published records and escalation

**Done when:** the whole moderation workflow can be demonstrated and tests prove that unpublished reports have no effect.

## Phase 8: M4 sandbox

- [ ] Detailed design, including a second look at [ADR-006](decisions/006-sandbox-container-model.md), approved first
- [ ] Hardened container, isolated networks and egress proxy
- [ ] Attack test suite passing before any page analysis is built
- [ ] Redirects, login forms, brand mismatch, downloads and screenshots
- [ ] Cloaking check

**Done when:** the network layer blocks every attack test and all rules in proposal Table 4.5 work on local test pages. CI never opens live phishing sites.

## Phase 9: Report outputs

- [ ] PDF export
- [ ] Expiring share links, with the token kept out of the logged path
- [ ] Retention cleanup job

**Done when:** a report can be exported, shared, expired and deleted, with a test for each.

## Phase 10: Frontend

- [ ] React, Vite and Tailwind setup
- [ ] Message form and screenshot upload
- [ ] Progress and risk report views
- [ ] Community reporting and moderation
- [ ] Responsive design and end-to-end tests

**Done when:** the full journey works in a browser and no API key is in the client bundle.

## Phase 11: Evaluation and hardening

- [ ] Export of saved observations
- [ ] Baselines B1 to B4
- [ ] Weight tuning inside cross-validation
- [ ] Ablation, latency and quota measurements
- [ ] Separate real-only and real-plus-synthetic results
- [ ] Security review, final documentation and demonstration

**Done when:** every reported number can be reproduced from a script and held-out data.

## Parallel research work

This doesn't need code and can delay the project if it starts late:

- [ ] Ethics and consent approval, **before any data is collected**
- [ ] Retention periods confirmed with the guide
- [ ] False-positive cap for weight tuning agreed with the guide, before data collection
- [ ] 100–150 messages collected, anonymised and labelled
- [ ] Verified brand and agency domain list
- [ ] Literature base extended towards its target
