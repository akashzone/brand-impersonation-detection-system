# ADR-009: Jest for the server, Vitest for the client

**Status:** Accepted, 2026-12-23 (D6)

## Context

The backend uses CommonJS (`require`). The frontend uses Vite and ES modules (`import`). Vitest's module mocking is designed for `import` and doesn't intercept `require`, and our server tests need to mock external APIs.

## Decision

- **Server:** Jest, with Supertest for API tests.
- **Client:** Vitest.
- **Full user journeys:** Playwright.

## Consequences

- There are two unit-test tools, but their everyday syntax (`describe`, `it`, `expect`) is almost the same.
- Automated tests never call real external APIs.
