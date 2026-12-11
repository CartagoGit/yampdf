---
id: x-d4067cb1
title: "Preserve the selected Preview template during startup"
kind: fix
status: review
type: proposal
track: product
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T08:59:17.023Z
---

# x-d4067cb1 — Preserve the selected Preview template during startup

## goal

An early template selection stays authoritative while the Preview restores local media and initializes the blank document. A later template still wins when two final renders complete out of order.

## why

The browser regression timed out while waiting for the first staged render. The studio enables its template picker before the asynchronous default initialization settles, and the empty-template path currently clears state even if the application has become stale.

## non-goals

- Keep preset format, projection consent, ownership of published PDF bytes and rendering APIs unchanged.

## slices

- global_gate: none

### S1 — Honor the latest application intent during default initialization
- **Status**: pending
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse the existing template application revision to apply the default only while the editor has no selected intent. Perform empty-state bookkeeping only after the application succeeds. Keep the existing final publication identity assertions.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'startup|older template completion|inline diagnostics|format feedback' --bail` verifies early template selection, application order and the matching final PDF, plus editor diagnostics after explicit server validation consent."
  - "`bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'header template selection|visual shell uses' --bail` verifies the first selected template publishes and the branded workspace retains an accessible local media picker."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @e634029
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @e634029
- ledger: {"activeMs":275779,"agent":"gpt-6.2-sol","at":"2026-12-11T09:09:07.779Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-d4067cb1-S1/preserve-preview-template-intent-at-startup","wallMs":275779}
- shipped-in: `9b2ea11e20a3`

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'startup|older template completion|inline diagnostics|format feedback' --bail` verifies early template selection, application order and the matching final PDF, plus editor diagnostics after explicit server validation consent.
- `bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'header template selection|visual shell uses' --bail` verifies the first selected template publishes and the branded workspace retains an accessible local media picker.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T08:59:20.762Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-d4067cb1-all-G3/preserve-preview-template-intent-at-startup"}
