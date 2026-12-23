# ADR-001: Express API and worker in one codebase

**Status:** Accepted, 2026-12-23

## Context

The proposal (Table 4.1) suggests a "Python web service (indicative)" as the orchestrator. `CLAUDE.md` approves Node.js and Express. OCR, LLM calls and browser analysis can take many seconds, which is too long to hold an HTTP request open.

## Decision

Use one Node.js/Express codebase that runs as two processes:

- **API process:** validates input, creates a report record, queues a job and answers `202 Accepted`.
- **Worker process:** takes jobs from BullMQ, runs the detection modules and saves the results.

The browser sandbox is separate from both, because it handles hostile content.

## Consequences

- Slow analysis can't block the API, and the two processes can be restarted independently.
- The code stays in one place, so this isn't a microservice system.
- Clients must poll for results.
- The report must state that the implementation differs from the indicative Python choice. The research method is unaffected.
