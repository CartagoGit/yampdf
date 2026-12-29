---
id: v-4e6f3663
title: "Batch immutable Git reads in release planning"
kind: perf
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T08:43:17.524Z
---

# v-4e6f3663 — Batch immutable Git reads in release planning

## goal

Reduce release-planner process startup and blob-reading time while preserving exact release decisions and certification.

## why

On integrated commit 1dd818daf1e0a0d291c1a748f03a1f5437af8130 a read-only release plan took 24.72 seconds. Git Trace2 counted 1,061 git show processes consuming 17.743 seconds and 96 ls-tree processes. The exact pin was enforced, but redundant process startup delayed every plan, dry-run and gate.

## non-goals

- No changes to version selection, release or attestation rules, promotion scope, public packages or evidence freshness.

## slices

- global_gate: none

### S1 — Read exact fingerprint blobs in bounded batches
- **Status**: review
- **Files**: `tools/scripts/release/engine/git.helper.ts`, `tools/scripts/release/engine/fingerprint.service.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`
- **Gate**: type
- **Decisions**: Use canonical Git object reads for bounded batches of immutable blob references, retaining existing fallbacks for missing objects and symbolic refs. Preserve original bytes, path order, and all fingerprint and failure semantics. Measure like-for-like on a fixed repository snapshot before landing.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts` with equivalence coverage for ordinary, empty and missing blobs, unusual paths, and neutral release outcomes."
  - "Compare at least three uninstrumented runs of `bun run release:plan --json` on the same pinned source and compare one Git Trace2 run before and after. Require identical canonical output and exit status, lower median time, and fewer git show invocations."
  - "Run `bun run typecheck` and `bun run validate` with no bypass or coverage reduction."
- shipped-in: `2a606a679dca`
- ledger: {"activeMs":82352,"agent":"gpt-6-luna","at":"2026-12-29T14:31:17.352Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/v-4e6f3663-S1/batch-immutable-git-reads-in-release-planning","wallMs":18821352}
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @c970fc4

## acceptance

- Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts` with equivalence coverage for ordinary, empty and missing blobs, unusual paths, and neutral release outcomes.
- Compare at least three uninstrumented runs of `bun run release:plan --json` on the same pinned source and compare one Git Trace2 run before and after. Require identical canonical output and exit status, lower median time, and fewer git show invocations.
- Run `bun run typecheck` and `bun run validate` with no bypass or coverage reduction.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T08:43:26.319Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-4e6f3663-all/work"}
