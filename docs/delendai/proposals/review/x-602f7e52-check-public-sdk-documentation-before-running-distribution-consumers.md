---
id: x-602f7e52
title: "Check public SDK documentation before running distribution consumers"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T13:36:42.969Z
---

# x-602f7e52 — Check public SDK documentation before running distribution consumers

## goal

Fail fast on unverifiable exact public package documentation before starting costly SDK installations and rendering.

## why

Lifecycle qualification currently completes the full installed consumer matrix before discovering permanent README, source or public Pages mismatches. Registry documentation for recorded publications can be proven independently. A public native asset without a recorded receipt remains a special case and must use freshly verified consumer evidence.

## non-goals

- No publication, acceptance bypass, reuse of local matrix JSON as an admission receipt, or change to the pinned release.

## slices

- global_gate: none

### S1 — Preflight exact package documentation and preserve successful live observations
- **Status**: review
- **Files**: `tools/scripts/release/engine/record-alpha-distribution.script.ts`, `tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`, `docs/versioning.md`
- **Gate**: type
- **Decisions**: Use the real existing public documentation observer before installing. Preserve observation identity on the same ledger commit, retain native fallback only from verified live consumer evidence, and never write the ledger on partial evidence.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`; prove that a documentation defect prevents any install, successful observations are not repeated when native evidence is deferred, and missing exact candidates fail before any live network work."
  - "Run `bun run typecheck` and `bun run validate`; retain current alpha and production gates."
- shipped-in: `52b8824b6fcd`
- review-state: in_review
- review-implementer: gpt-6.1-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts @a9df6a9

## acceptance

- Run `bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`; prove that a documentation defect prevents any install, successful observations are not repeated when native evidence is deferred, and missing exact candidates fail before any live network work.
- Run `bun run typecheck` and `bun run validate`; retain current alpha and production gates.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T13:36:51.042Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-602f7e52-all/distribution-docs-preflight"}
