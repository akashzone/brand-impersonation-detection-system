# ADR-014: Prisma 7, pinned to an exact version

**Status:** Accepted, 2026-12-24

## Context

The latest Prisma is 8.0.1. It needs Node.js 22.18 or later, and the development machine has 22.15. It is also a new major version with a different internal design.

Prisma 7 has two ways to generate its client. The newer one, `prisma-client`, creates TypeScript. The older one, `prisma-client-js`, creates CommonJS JavaScript.

## Decision

Use Prisma 7.10.1 with the `prisma-client-js` generator. Pin `prisma`, `@prisma/client` and `@prisma/adapter-pg` to exactly the same version, because they must match.

## Consequences

- It works with our CommonJS server and needs no TypeScript.
- Moving to Prisma 8 later is a separate task, and needs a newer Node.js first.
- `npm audit` reports 4 high-severity warnings, all from the `prisma` command-line tool: `effect`, which it uses for its settings, and `mysql2`, a MySQL driver we don't use. The running server loads neither. Check again when CI is set up.
- **Update, 2026-12-24:** `overrides` in the root `package.json` now move both packages to patched versions, and the warnings are gone. Remove the overrides when Prisma itself uses patched versions.
