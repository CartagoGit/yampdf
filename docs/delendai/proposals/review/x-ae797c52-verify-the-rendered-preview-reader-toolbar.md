---
id: x-ae797c52
title: "Verify the rendered Preview reader toolbar"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T01:10:04.851Z
---

# x-ae797c52 — Verify the rendered Preview reader toolbar

## goal

Certify the reader toolbar on the native controls emitted by the shared action components.

## why

The integrated shared action components render native controls, and the hosted reader suite still searches for native markup in raw TSX.

## non-goals

- Change Preview toolbar behavior or styles.

## slices

- global_gate: none

### S1 — Verify the rendered native controls
- **Status**: review
- **Files**: `apps/preview/tests/reader.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "In apps/preview/tests/reader.spec.ts verify page jump, zoom, fit commands, and both export links in rendered markup."
  - "Run `bun run typecheck` and `bun run validate`."
- criterion-evidence: 1 pass apps/preview/tests/reader.spec.ts @810beb8
- ledger: {"activeMs":111234,"agent":"gpt-6-luna","at":"2026-12-15T01:16:10.234Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-ae797c52-S1/rendered-preview-toolbar","wallMs":111234}
- shipped-in: `1e6e4a7afb6f`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass apps/preview/tests/reader.spec.ts @810beb8

## acceptance

- In apps/preview/tests/reader.spec.ts verify page jump, zoom, fit commands, and both export links in rendered markup.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T01:10:12.573Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-ae797c52-all-G2/work"}
