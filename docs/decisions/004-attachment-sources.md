# ADR-004: No upload of suspicious files

**Status:** Accepted, 2026-12-23 (D2)

## Context

M2 scores file types and file hashes, but the proposal's inputs are only text and screenshots. Accepting suspicious files would mean storing live malware on our server.

## Decision

M2 gets file information from two places only:

1. **Filenames mentioned in the message**, such as `MediaKit_2026.zip`. Only the file-type rules apply, because we don't have the file.
2. **Files the sandbox downloads.** They are hashed in quarantine and never opened. Only the hash and file type leave the sandbox.

The only file a user can upload is a screenshot image.

## Consequences

- The main server never holds a suspicious file.
- When only a filename is known, evidence must say that the file itself was not checked.
- A malicious attachment with a harmless-looking name can be missed. This is a limitation to report.
