---
id: x-80fdb9db
title: "Preserve Preview command timing and stylesheet contracts"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T12:22:31.677Z
---

# x-80fdb9db — Preserve Preview command timing and stylesheet contracts

## goal

Keep the compiled client compatible with the native command and Sass contracts.

## why

Certification failed four Preview tests on the shared build.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Restore command and Sass compatibility
- **Status**: review
- **DependsOn**: [f-46a5815c]
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/client/styles/style.scss`
- **Gate**: type
- **Decisions**: Read the existing dataset and keep Sass imports contiguous.
- acceptance:
  - "Run `bun test apps/preview/tests/preview-command-timing.spec.ts apps/preview/tests/editor.spec.ts` with all cases passing."
- shipped-in: `3e4c63ddabe0`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/preview-command-timing.spec.ts apps/preview/tests/editor.spec.ts` with all cases passing.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":90528,"agent":"gpt-6.3-astra","at":"2026-12-30T12:22:38.072Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-80fdb9db-all/preview-contracts","wallMs":90528}
