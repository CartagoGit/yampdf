---
id: x-28e882a0
title: "Keep Preview exports bound to the displayed final PDF"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T00:21:32.504Z
---

# x-28e882a0 — Keep Preview exports bound to the displayed final PDF

## goal

Open and Download serve the exact final PDF already accepted by the current browser session, including when a later commit response is delayed.

## why

A live Chromium check with a held commit response proves the server can advance /api/pdf while the visible viewer and summary still show the last acknowledged PDF. The existing links then export a different PDF from the one the user sees.

## non-goals

- Keep the public Preview server PDF route and response contract compatible.
- Server/client reconciliation after a lost acknowledgement is a follow-up; this change guarantees correct user-visible exports and bootstrap.

## slices

- global_gate: none

### S1 — Share one acknowledged final PDF across Preview viewer and export links
- **Status**: pending
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep the displayed final PDF and its export URLs managed by the viewer, with replacement and page lifecycle cleanup. Confirm bootstrap publication identity before accepting PDF bytes. Keep Open and Download disabled until an acknowledged final is present.
- acceptance:
  - "`bun run typecheck` exits 0."
  - "`bun test apps/preview/tests/browser.spec.ts --timeout 120000` exits 0, including the deferred commit response regression, exact PDF equality for Open and Download, and reloading the current server publication."
  - "`bun test apps/preview/tests/preview.spec.ts --timeout 120000` exits 0 and checks the initial disabled controls."
  - "`bun run validate` exits 0."
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @4c6661e
- criterion-evidence: 3 fail apps/preview/tests/preview.spec.ts @4c6661e
- ledger: {"activeMs":94699,"agent":"gpt-6.2-sol","at":"2026-12-11T00:37:37.699Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-28e882a0-S1/acknowledged-export","wallMs":94699}
- shipped-in: `749d4a214ad2`

## acceptance

- `bun run typecheck` exits 0.
- `bun test apps/preview/tests/browser.spec.ts --timeout 120000` exits 0, including the deferred commit response regression, exact PDF equality for Open and Download, and reloading the current server publication.
- `bun test apps/preview/tests/preview.spec.ts --timeout 120000` exits 0 and checks the initial disabled controls.
- `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T00:21:36.185Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-28e882a0-all/work"}
