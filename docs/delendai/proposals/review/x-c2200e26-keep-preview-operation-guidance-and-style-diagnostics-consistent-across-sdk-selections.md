---
id: x-c2200e26
title: "Keep Preview operation guidance and style diagnostics consistent across SDK selections"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T03:29:49.356Z
---

# x-c2200e26 — Keep Preview operation guidance and style diagnostics consistent across SDK selections

## goal

Show the same localized controls, highlighted SDK examples and actionable validation diagnostics in the browser and CLI. Handle stylesheet changes without silently relabelling a CSS template as indented Sass.

## why

A built-in stylesheet fails on selection, Summary hides the reason, the operation reference overlaps the editor and some SDK examples render as unstyled English text.

## non-goals

- Do not execute user-supplied callbacks in Pages or silently replace author edits with example content.

## slices

- global_gate: none

### S1 — Preserve template styles, surface errors and localize the operation inspector
- **Status**: review
- **Files**: `apps/preview/src/client/operation-workspace.ui.ts`, `apps/preview/src/client/operation-sdk-example.ui.ts`, `apps/preview/src/client/highlight.ui.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/styles/components/_editor.scss`, `apps/preview/src/client/styles/components/_static-studio.scss`, `apps/preview/src/client/styles/components/_summary.scss`, `apps/preview/src/client/format.ui.ts`, `apps/preview/src/client/copy-code.ui.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/src/features/summary/summary-feature.service.ts`, `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/capabilities.spec.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/docs/tests/playground.spec.ts`, `libs/app-shell/operation-guide.constant.ts`, `apps/docs/src/i18n/example-guide.constant.ts`, `apps/docs/tests/studio-data-variant.spec.ts`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/styles/components/_data.scss`
- **Gate**: type
- **Decisions**: Keep SDK samples driven by the capability catalog. Use the existing editor, diagnostics and dropdown components. Preserve the trusted template boundary.
- acceptance:
  - "Run `bun test apps/preview/tests/editor.spec.ts` and exercise selected operation and stylesheet controls in Chromium."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `3b568f68e589`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/editor.spec.ts` and exercise selected operation and stylesheet controls in Chromium.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1370632,"agent":"gpt-6.3-astra","at":"2026-12-31T03:29:56.414Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-c2200e26-all/studio-feedback","wallMs":1370632}
