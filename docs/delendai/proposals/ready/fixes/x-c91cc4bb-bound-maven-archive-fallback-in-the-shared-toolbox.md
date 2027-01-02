---
id: x-c91cc4bb
title: "Bound Maven archive fallback in the shared toolbox"
kind: fix
status: ready
type: proposal
track: quality
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T16:20:36.841Z
---

# x-c91cc4bb — Bound Maven archive fallback in the shared toolbox

## goal

Fetch the pinned Maven distribution from Maven Central first and keep Apache fallback servers under a bounded budget.

## why

Both Apache servers timed out in benchmark refresh run 52560685689, blocking the shared toolbox before any measurements ran. The same pinned archive on Central passed the existing SHA512 check.

## non-goals

- No changes to Maven version, digest, signing, or publishing permissions.

## slices

- global_gate: none

### S1 — Verify the pinned distribution from each allowed mirror
- **Status**: pending
- **Files**: `docker/toolbox/Dockerfile`, `tools/scripts/toolbox/toolbox-build.spec.ts`
- **Gate**: type
- **Decisions**: Share HTTPS-only download flags across mirrors, bound requests and verify the pin before extraction. Cover failure and fallback without a network dependency.
- acceptance:
  - "Run `bun test tools/scripts/toolbox/toolbox-build.spec.ts` with a cold primary, fallback, digest mismatch and complete failure."
  - "Run `bun run validate` and verify the SHA512 from the public primary mirror."

## acceptance

- Run `bun test tools/scripts/toolbox/toolbox-build.spec.ts` with a cold primary, fallback, digest mismatch and complete failure.
- Run `bun run validate` and verify the SHA512 from the public primary mirror.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-29T16:20:55.221Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-c91cc4bb-all-G2/toolbox-download-reliability"}
