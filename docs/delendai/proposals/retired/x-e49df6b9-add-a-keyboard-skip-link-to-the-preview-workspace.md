---
id: x-e49df6b9
title: "Add a keyboard skip link to the Preview workspace"
kind: fix
status: retired
type: proposal
track: preview
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T09:51:16.847Z
---

# x-e49df6b9 — Add a keyboard skip link to the Preview workspace

## goal

Give keyboard users a localized, first-focus shortcut from Preview chrome to the actual workspace landmark, matching the existing Docs shell behavior.

## why

Preview already injects a semantic main#preview-content but its shared PreviewChrome has no skip link and the main is not focusable. Docs has a tested skip-to-content path; Preview users otherwise traverse the sticky brand and preference controls before reaching the editor. The shared app-shell style and Preview translations can provide the same behavior without duplicating Docs styling or changing runtime operations.

## non-goals

- Do not alter Preview editor, viewer, Merge, runtime, server, or theme behavior beyond the shared skip-link presentation.
- Do not duplicate Docs CSS; use the shared app-shell chrome style and Preview's existing two-locale translation surface.
- Do not deploy, publish registries, or modify held Docs/Packagist proposals.

## slices

- global_gate: none

### S1 — Provide localized Preview skip navigation
- **Status**: pending
- **Files**: `libs/app-shell/preview-chrome.component.tsx`, `libs/app-shell/preview-chrome.constant.ts`, `libs/app-shell/_chrome.scss`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: Render one app-shell__skip anchor before Preview chrome, point it to #preview-content, localize English/Spanish copy in PREVIEW_CHROME_TRANSLATIONS, reuse shared focus-visible styling, and make the injected main tabIndex=-1. Preserve all existing controls and real Preview behavior.
- acceptance:
  - "Run `bun test apps/preview/tests/preview-ui.unit.spec.ts -t 'Preview chrome exposes' --bail` and require the localized anchor and focusable main assertions."
  - "Run `bun test --timeout 60000 apps/preview/tests/browser.spec.ts -t 'Preview skip link' --bail` with the pinned managed engine; verify Tab selects the skip link and Enter focuses #preview-content."
  - "Run `bun run typecheck` and `bun run validate`; confirm the diff is limited to shared Preview chrome, Preview main injection, and focused tests."

## acceptance

- Run `bun test apps/preview/tests/preview-ui.unit.spec.ts -t 'Preview chrome exposes' --bail` and require the localized anchor and focusable main assertions.
- Run `bun test --timeout 60000 apps/preview/tests/browser.spec.ts -t 'Preview skip link' --bail` with the pinned managed engine; verify Tab selects the skip link and Enter focuses #preview-content.
- Run `bun run typecheck` and `bun run validate`; confirm the diff is limited to shared Preview chrome, Preview main injection, and focused tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T09:51:23.270Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-e49df6b9-all/work"}
