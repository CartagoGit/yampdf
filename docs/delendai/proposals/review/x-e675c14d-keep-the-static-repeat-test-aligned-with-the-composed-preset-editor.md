---
id: x-e675c14d
title: "Keep the static repeat test aligned with the composed preset editor"
kind: fix
status: review
type: proposal
track: product
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T08:53:19.360Z
---

# x-e675c14d — Keep the static repeat test aligned with the composed preset editor

## goal

The repeat markup test covers static form wiring while the browser design suite verifies generated preset overlay IDs and accessibility.

## why

The integrated editor now derives each syntax overlay ID from its editor component. A legacy source-text assertion expects the generated output to appear literally in the component source.

## non-goals

- Keep the Preview product code, focus and highlighting behavior unchanged.

## slices

- global_gate: none

### S1 — Use rendered design coverage for generated repeat overlay IDs
- **Status**: pending
- **Files**: `apps/preview/tests/repeat.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep the static form wiring checks in repeat.spec and rely on the existing three-viewport live assertions for generated overlay nodes.
- acceptance:
  - "`bun test apps/preview/tests/repeat.spec.ts --bail` verifies repeat form wiring and its real three-page render."
  - "`bun run validate` passes."
- criterion-evidence: 1 fail apps/preview/tests/repeat.spec.ts @1c9a4de
- ledger: {"activeMs":108649,"agent":"gpt-6.2-sol","at":"2026-12-11T08:56:27.649Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-e675c14d-S1/align-static-repeat-test-with-composed-editor","wallMs":108649}
- shipped-in: `6e31b670223c`

## acceptance

- `bun test apps/preview/tests/repeat.spec.ts --bail` verifies repeat form wiring and its real three-page render.
- `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T08:53:21.758Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-e675c14d-all-G2/align-static-repeat-test-with-composed-editor"}
