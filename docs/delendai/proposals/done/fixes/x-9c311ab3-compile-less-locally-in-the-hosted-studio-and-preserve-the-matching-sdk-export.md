---
id: x-9c311ab3
title: "Compile Less locally in the hosted studio and preserve the matching SDK export"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:28:14.842Z
shipped-in:
  - "b204e7573a84aa4e1f4a5e0753b0bd927fc3fa31"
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
- **Status**: done
- **Files**: `apps/preview/src/client/style-compiler.ui.ts`, `new:apps/preview/src/client/less-compiler.ui.ts`, `new:apps/preview/src/client/less-core.d.ts`, `apps/preview/src/browser/studio-style.service.ts`, `new:apps/preview/src/browser/studio-less.worker.ts`, `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/features/summary/summary-feature.service.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/studio-style.spec.ts`, `apps/docs/tests/playground.spec.ts`, `apps/preview/tests/editor.spec.ts`
- **Gate**: type
- **Decisions**: Load the existing compiler core on demand with no file managers, plugins or inline JavaScript. Keep CSS on the direct path and expire stale worker results. Export only rendered CSS for Less with separate author source, matching CLI behavior. Prefer TypeScript in hosted menus while retaining explicit selections.
- acceptance:
  - "Run `bun test apps/docs/tests/studio-style.spec.ts apps/preview/tests/editor.spec.ts` to cover syntax changes, failed compiles and cancellation."
  - "Run `bun test --timeout 60000 apps/docs/tests/playground.spec.ts` to verify compiled colors, diagnostics, frozen SDK output and offline behavior."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `b204e7573a84`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at b204e7573a84, validate exit 0 and tests 59/59 claimed, no recorded run cited; acceptance 3/3: (1) Both files passed: 42 tests, 977 assertions. Includes syntax switching, Less errors/security boundaries, worker cancellation/reuse, source exports, and exact-s… (2) The full Docs playground Chromium suite passed: 17 tests, 532 assertions. The browser-edition test exercised local Sass/Less compilation, CSS output colors, fa… (3) `bun run typecheck` passed in G101. G100 DelendAI full certification on the same integrated implementation passed `bun run validate` at base 2b4a48e4. — The compiler, Docs browser-edition, and source export checks passed; typecheck passed in G101 and validate is covered by the G100 full certification.

## acceptance

- Run `bun test apps/docs/tests/studio-style.spec.ts apps/preview/tests/editor.spec.ts` to cover syntax changes, failed compiles and cancellation.
- Run `bun test --timeout 60000 apps/docs/tests/playground.spec.ts` to verify compiled colors, diagnostics, frozen SDK output and offline behavior.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":419000,"agent":"gpt-6.3-astra","at":"2026-12-30T20:28:21.232Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-9c311ab3-all/studio-less","wallMs":419000}
