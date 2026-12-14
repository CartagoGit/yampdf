---
id: f-6cd1c701
title: "f-ed1ed80d S4 follow-up: Certify the eight release workers from their native build targets"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-14
follows: f-ed1ed80d S4
---

# f-6cd1c701 — f-ed1ed80d S4 follow-up: Certify the eight release workers from their native build targets

## goal

Meet the criteria deepseek-v4.1-flash found unmet in f-ed1ed80d S4:

- The worker-artifacts workflow certifies the promoted source, runs native PDF inspection for exactly eight platform targets, and uploads a complete Actions bundle containing the canonical manifest, binary hashes and build receipts.: Hosted run 49160853245 at 5107eb033421 concluded failure. certify-source succeeded and 7 of 8 build-worker jobs succeeded, but build-worker (linux-x64-musl, x86_64-unknown-linux-musl) failed at the step Record native worker proof, so assemble-artifacts was skipped and no complete Actions bundle with the canonical manifest, binary hashes and build receipts was produced. A later run at 8782bcee succeeded, but it is not this slice's delivered commit.

## why

The review of f-ed1ed80d S4 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-ed1ed80d: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Certify the eight release workers from their native build targets
- **Status**: review
- **Files**: `docs/distribution.md`
- **Gate**: type
- **Decisions**: Use complete hosted source, native inspection, assembly and attachment proof for v0.22.0 under PR 49. The musl regression is covered by the successful Linux x64 and arm64 native jobs. Document independent artifact checksum and receipt verification without duplicating target definitions.
- acceptance:
  - "`gh run view 49210195256 --repo CartagoGit/yampdf --json headSha,jobs` shows the exact promoted main commit, eight successful native build inspections and successful assembly and release attachment."
  - "`bun tools/scripts/package/worker-artifacts.script.ts matrix` lists the eight targets matching the published manifest and eight native inspection receipts. Independent verification checks all eleven files against the published SHA256SUMS."
  - "`bun run validate` succeeds with the documented consumer verification steps."
- shipped-in: `f3a3058baec0`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- The worker-artifacts workflow certifies the promoted source, runs native PDF inspection for exactly eight platform targets, and uploads a complete Actions bundle containing the canonical manifest, binary hashes and build receipts.
- `gh run view 49210195256 --repo CartagoGit/yampdf --json headSha,jobs` shows the exact promoted main commit, eight successful native build inspections and successful assembly and release attachment.
- `bun tools/scripts/package/worker-artifacts.script.ts matrix` lists the eight targets matching the published manifest and eight native inspection receipts. Independent verification checks all eleven files against the published SHA256SUMS.
- `bun run validate` succeeds with the documented consumer verification steps.
