---
id: f-242792bc
title: "f-6375732e S7 follow-up: Animate copy feedback and ordered merge queue updates"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-11
follows: f-6375732e S7
---

# f-242792bc — f-6375732e S7 follow-up: Animate copy feedback and ordered merge queue updates

## goal

Deliver f-6375732e S7, which was added while f-6375732e was in review:

- The real merge browser case in `bun test apps/preview/tests/browser.spec.ts --test-name-pattern "merge dialog orders PDF inputs"` preserves order and publication; `bun test apps/preview/tests/editor.spec.ts --test-name-pattern "exact-source copy control"` preserves copied text and feedback.: S7 was added while f-6375732e was in review

## why

A proposal in review never returns to work: f-6375732e S7 is delegated here (follow-up), so the rest of f-6375732e is judged as delivered and this work is queued in ready.

## non-goals

- Reopening f-6375732e: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Animate copy feedback and ordered merge queue updates
- **Status**: pending
- **Files**: `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/styles/components/_buttons.scss`, `apps/preview/src/client/styles/components/_pdf-merge.scss`, `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "The real merge browser case in `bun test apps/preview/tests/browser.spec.ts --test-name-pattern "merge dialog orders PDF inputs"` preserves order and publication; `bun test apps/preview/tests/editor.spec.ts --test-name-pattern "exact-source copy control"` preserves copied text and feedback. — proven by a spec `delendai work deliver` runs"
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @5a85b2f
- ledger: {"activeMs":147181,"agent":"gpt-6.2-sol","at":"2026-12-11T16:19:25.181Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-242792bc-S1/animate-exact-copy-and-merge-feedback","wallMs":147181}
- shipped-in: `6a67938035b2`

## acceptance

- The real merge browser case in `bun test apps/preview/tests/browser.spec.ts --test-name-pattern "merge dialog orders PDF inputs"` preserves order and publication; `bun test apps/preview/tests/editor.spec.ts --test-name-pattern "exact-source copy control"` preserves copied text and feedback.
