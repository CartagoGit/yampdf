---
id: v-68622de0
title: "Reuse exact runtime evidence for generated application versions across Pages releases"
kind: perf
status: review
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T00:41:36.098Z
---

# v-68622de0 — Reuse exact runtime evidence for generated application versions across Pages releases

## goal

Preserve mandatory Docs, MCP and exact-SHA certification while avoiding repeat Core, bindings and Preview suites for mechanically generated application-only version deltas.

## why

The 0.72.0 preparation repeated the full runtime matrix after a successful Preview run. The existing proof only understands Downloads and Benchmarks patch metadata.

## non-goals

- Never skip CI, relax runtime coverage, change publication authority or modify the active 0.72.0 promotion.

## slices

- global_gate: none

### S1 — Check every generated application version and retain coverage for unchanged runtime inputs only
- **Status**: review
- **DependsOn**: [x-f724ac9d, v-680433fb, x-080baefa, v-b5e675b2, x-6193847d, v-5205b074, v-c0dcf9fb]
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/release/engine/version_files.service.ts`
- **Gate**: type
- **Decisions**: Reuse the Release Engine version generator. Require matching ledger, compatibility and Preview constant at every changed commit. Preserve all runtime checks on malformed inputs, unknown metadata, missing evidence, actual code changes and reversals.
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts` with generated patch and numeric minor app metadata, intervening rollback, malformed source, actual runtime edits, absent retained coverage and exact job results."
  - "Run `bun run validate` and `bun run typecheck` and replay the historical release diff locally without publishing it."
- shipped-in: `cd48106a3da7`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts` with generated patch and numeric minor app metadata, intervening rollback, malformed source, actual runtime edits, absent retained coverage and exact job results.
- Run `bun run validate` and `bun run typecheck` and replay the historical release diff locally without publishing it.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":533133,"agent":"gpt-6.3-astra","at":"2026-12-31T00:41:41.867Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/v-68622de0-all/app-proof","wallMs":1171133}
