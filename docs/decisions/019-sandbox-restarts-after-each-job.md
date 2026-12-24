# ADR-019: The sandbox container restarts after every job

**Status:** Accepted, 2026-12-24. Replaces the recycling rule in [ADR-006](006-sandbox-container-model.md).

## Context

ADR-006 chose one long-running container that is replaced after a number of jobs, and asked for a second look before building it. The proposal wants a fresh container for each job, but starting containers needs the Docker socket, which we don't want to give to the worker.

## Decision

- **The program in the container ends after every job, and Docker's own restart rule starts it again.** The disk is read-only, and temporary storage is emptied on a restart. Each job therefore begins in a clean state, and nobody needs the Docker socket.
- **One job is one message**, with at most three links. Each link gets a new browser.
- **Two containers on their own networks.** The sandbox has no route anywhere except to the egress container. That container checks every destination, connects only to public addresses, and passes the worker's requests on to the sandbox.
- **Chromium's own sandbox stays on.** It needs permission to create user namespaces, so the container uses Playwright's seccomp profile. We added `chroot` to it, which works only inside such a namespace.
- **The containers are not in the main `compose.yaml`**, so they can't share a network with PostgreSQL or Redis.

## Consequences

- One job runs at a time, and the restart takes some seconds. The worker waits for its turn.
- It is the same container and not a new one, so this is still a small deviation to report. The difference matters only if an attacker can break out of the container itself.
- A page that takes over the browser could stop the restart. A time limit ends the program after 100 seconds, but code running as the same user might prevent that.
- The sandbox shares the kernel of the host. In production it should run on a machine of its own.
- Docker Desktop and GitHub's Linux machines both run these containers in our tests.
