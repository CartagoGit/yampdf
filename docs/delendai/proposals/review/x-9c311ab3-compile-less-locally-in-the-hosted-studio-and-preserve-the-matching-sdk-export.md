---
id: x-9c311ab3
title: "Compile Less locally in the hosted studio and preserve the matching SDK export"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:28:14.842Z
---

# x-9c311ab3 — Compile Less locally in the hosted studio and preserve the matching SDK export

## goal

Offer all four authoring syntaxes with a bounded offline compiler and a readable, valid SDK project from the active document.

## why

Pages disables Less, cannot export its source and defaults to a duplicated C ABI label after filtering browser-only projections.

## non-goals

- Do not execute imported content, add an HTTP render server, or teach the Rust core a different stylesheet language.

## slices

- global_gate: none

### S1 — Use a shared isolated compiler and preserve source identity in the browser draft
- **Status**: review
- **Files**: `apps/preview/src/client/style-compiler.ui.ts`, `new:apps/preview/src/client/less-compiler.ui.ts`, `new:apps/preview/src/client/less-core.d.ts`, `apps/preview/src/browser/studio-style.service.ts`, `new:apps/preview/src/browser/studio-less.worker.ts`, `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/features/summary/summary-feature.service.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/studio-style.spec.ts`, `apps/docs/tests/playground.spec.ts`, `apps/preview/tests/editor.spec.ts`
- **Gate**: type
- **Decisions**: Load the existing compiler core on demand with no file managers, plugins or inline JavaScript. Keep CSS on the direct path and expire stale worker results. Export only rendered CSS for Less with separate author source, matching CLI behavior. Prefer TypeScript in hosted menus while retaining explicit selections.
- acceptance:
  - "Run `bun test apps/docs/tests/studio-style.spec.ts apps/preview/tests/editor.spec.ts` to cover syntax changes, failed compiles and cancellation."
  - "Run `bun test --timeout 60000 apps/docs/tests/playground.spec.ts` to verify compiled colors, diagnostics, frozen SDK output and offline behavior."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `b204e7573a84`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/studio-style.spec.ts apps/preview/tests/editor.spec.ts` to cover syntax changes, failed compiles and cancellation.
- Run `bun test --timeout 60000 apps/docs/tests/playground.spec.ts` to verify compiled colors, diagnostics, frozen SDK output and offline behavior.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":419000,"agent":"gpt-6.3-astra","at":"2026-12-30T20:28:21.232Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-9c311ab3-all/studio-less","wallMs":419000}
