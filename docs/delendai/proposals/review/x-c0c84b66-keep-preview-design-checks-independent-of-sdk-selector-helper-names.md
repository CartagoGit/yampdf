---
id: x-c0c84b66
title: "Keep Preview design checks independent of SDK selector helper names"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T11:15:13.983Z
---

# x-c0c84b66 — Keep Preview design checks independent of SDK selector helper names

## goal

Preview design tests protect dropdown presentation, and browser tests prove the runtime selector only offers supported projection languages.

## why

Push 48769757357 for the v0.13.0 candidate caught a design assertion tied to an old helper name. Go and .NET are valid merge examples, but the live projection dropdown deliberately filters them out.

## non-goals

- Do not change Preview runtime behavior, CSS, product assets, capability descriptors, code exports or the existing browser membership tests.

## slices

- global_gate: none

### S1 — Remove the duplicate source assertion covered by rendered language membership
- **Status**: pending
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts apps/preview/tests/capabilities.spec.ts --timeout 60000` keeps design and live language membership coverage green, including the desktop and phone dropdown tests."
  - "`bun run validate` passes and the only implementation path changed is the design test."
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @54d4ced
- ledger: {"activeMs":57215,"agent":"gpt-6.2-sol","at":"2026-12-11T11:22:48.215Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c0c84b66-S1/rely-on-rendered-sdk-selector","wallMs":57215}
- shipped-in: `401dbc126624`

## acceptance

- `bun test apps/preview/tests/design.spec.ts apps/preview/tests/capabilities.spec.ts --timeout 60000` keeps design and live language membership coverage green, including the desktop and phone dropdown tests.
- `bun run validate` passes and the only implementation path changed is the design test.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T11:15:17.738Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-c0c84b66-all-G2/scope-preview-dropdown-assertion-recovery"}
