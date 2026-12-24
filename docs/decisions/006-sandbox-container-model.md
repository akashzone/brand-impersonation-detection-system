# ADR-006: Long-running sandbox container, recycled

**Status:** Accepted, 2026-12-23 (D4). Reviewed in Phase 8: see [ADR-019](019-sandbox-restarts-after-each-job.md).

## Context

The proposal (§4.3.4) and `CLAUDE.md` §6 ask for a fresh container per job. For that, the worker must be able to start containers, which normally means giving it the Docker socket. Anyone who controls the Docker socket effectively has root on the host.

## Decision

Start with one hardened sandbox container that:

- uses a fresh browser context for each job, with no cookies or storage carried over;
- is replaced after a set number of jobs, and after any crash or timeout;
- runs as non-root with no host mounts, a read-only root filesystem where possible, dropped capabilities, and CPU, memory, process and time limits;
- has no secrets and no route to PostgreSQL or Redis;
- reaches the internet only through the egress proxy.

The worker never gets the Docker socket.

## Consequences

- **This is weaker than the requirement.** If a page exploits the browser, it could affect later jobs until the container is recycled.
- In Phase 8 we compare this with per-job containers started through a restricted launcher.
- If we keep this model, the final report must list it as a deviation.
