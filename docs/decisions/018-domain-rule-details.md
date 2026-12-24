# ADR-018: Details of the domain rules

**Status:** Accepted, 2026-12-24

## Context

Proposal Table 4.4 gives the points for M3 but leaves some cases open.

## Decision

- **An unknown age gives 30 points and the status `INCONCLUSIVE`.** The points come from the table; the status shows that something is missing. Some endings, such as `.de` and `.io`, have no RDAP server at all, so this is common.
- **A brand name joined to other letters counts only if it is clear.** `nike-collabs`, `nikecollabs` and `gymsharkfans` match. `appleton` and `nikon` don't. A name shorter than seven letters must stand between hyphens or be joined to a word from a fixed list, such as "collab" or "official".
- **A brand name in a subdomain counts as a combination**, as in `nike.com.evil.xyz`.
- **If several imitation rules match, one is reported**, in this order: known brand domain, lookalike letters, one letter away, extra words, other ending, two letters away.
- **A link to a bare IP address gives 30 points**, because its age is unknown too.

## Consequences

- Reports with `.de` or `.io` domains are always marked as incomplete.
- A brand's real regional domain that is missing from our list gets 60 points. The list must be checked before the evaluation.
