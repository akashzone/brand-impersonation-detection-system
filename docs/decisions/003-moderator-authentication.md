# ADR-003: Seeded moderator accounts, no public accounts

**Status:** Accepted, 2026-12-23 (D1)

## Context

The project has no registration or login. But published community records can raise a report to HIGH_RISK, and moderator decisions must be logged. Without authentication, anyone could publish a false record about a real brand.

## Decision

- Add a small `Moderator` table. Accounts are created by a seed script; there is no sign-up endpoint.
- Store passwords only as Argon2 hashes.
- Require authentication on `/api/moderation` and nowhere else.
- Creators still use the application without an account.

The choice between server-side sessions and tokens is made in Phase 7.

## Consequences

- This is an approved exception to "no user-account table" in `CLAUDE.md` §8.
- Every decision in the log can be tied to a moderator.
- We take on login security: rate limiting, secure cookies or tokens, and credential handling.
