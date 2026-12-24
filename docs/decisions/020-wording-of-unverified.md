# ADR-020: Wording of a low score that is not zero

**Status:** Accepted, 2026-12-24

## Context

The proposal shows every "Unverified" result as "No indicators found. This does not verify the message or the sender." A message that asks for a deposit from a Gmail address can score 25, which is also "Unverified". The report then said that nothing was found, right above a list of warning signs.

## Decision

The proposal's sentence is used only when the score is 0. From 1 to 33 points, the report says: "Some warning signs were found, but too few for a higher level. This does not verify the message or the sender."

The scores and the limits of the tiers stay as they are.

## Consequences

- The summary never contradicts the evidence.
- This is a small deviation from the wording in the proposal.
