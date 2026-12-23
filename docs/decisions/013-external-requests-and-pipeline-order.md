# ADR-013: Who may contact what, and in which order

**Status:** Accepted, 2026-12-23

## Context

The proposal expands URLs before checking them and runs M2, M3 and M4 in parallel. Two problems follow:

- If our backend followed a submitted link, an attacker could point it at internal systems. This is server-side request forgery (SSRF).
- The real domain behind a short link, and the hashes of downloaded files, are known only after M4 has run.

## Decision

**Only the sandbox opens submitted URLs.** The API and worker contact only fixed services: Gemini, VirusTotal, Google Safe Browsing and RDAP servers from the official IANA list. The worker also talks to the sandbox's narrow internal interface.

**VirusTotal is lookup-only.** We never submit a URL or file for scanning, because submissions can become visible to others and links may contain personal data. An unknown item is reported as "no record found".

**The pipeline has four stages:**

1. M1 extracts entities and scores the text.
2. M2, M3, M4 and M5 run in parallel on those entities.
3. M2, M3 and M5 check anything new that M4 found: final URLs, domains and download hashes.
4. The scoring engine combines the results.

When a module runs twice, it still returns one result, scored over everything it checked.

## Consequences

- SSRF protection is concentrated in the sandbox and its proxy.
- Reports with redirects or downloads take longer and use more quota.
- RDAP server addresses come from an outside list and RDAP can redirect, so the RDAP client still needs HTTPS-only and private-address checks.
