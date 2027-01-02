---
id: x-12b2eadb
title: "Restore SDK choices and export the current browser Preview source on Pages"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T18:43:47.323Z
shipped-in:
  - "2540b0d8f82c407f4a7631766b5bd16bb576d1e4"
---

# x-12b2eadb — Restore SDK choices and export the current browser Preview source on Pages

## goal

Use the same capability catalog, language icons and project exporter for Pages and the CLI without suggesting a native SDK was executed in the browser.

## why

Both public SDK menus have zero options because static startup skips the capabilities endpoint. The summary requires a native publication which static drafts never receive.

## non-goals

- No local service discovery, execution of callbacks or browser-side SDK claims. No changes to native publication identity.

## slices

- global_gate: none

### S1 — Restore SDK choices and export the current browser Preview source on Pages
- **Status**: done
- **Files**: `apps/docs/src/server/build.script.ts`, `apps/docs/tests/playground.spec.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/features/summary/summary-feature.service.ts`, `apps/preview/src/browser/static-studio.service.ts`
- **Gate**: type
- **Decisions**: Publish the generated capability catalog alongside the editor, share single-document input construction and use the existing Summary source generator. Identify drafts separately from final PDFs and clear stale exports. Defer source building to the visible Summary tab.
- acceptance:
  - "Run `bun test apps/docs/tests/playground.spec.ts apps/docs/tests/studio-style.spec.ts` to verify local catalog loading, real language logos, draft source switching, invalidation and recovery, without backend requests."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `54bbea4786a4`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 2540b0d8f82c, validate exit 0 and tests 15/15 claimed, no recorded run cited; acceptance 2/2: (1) Passed in .cache/yampdf/checkpoints/static-styles/sdks-spec.log: Bun 1.5.0, 15 tests, 507 assertions, 0 failures. Browser test confirms local catalog fetch, no… (2) Passed: .cache/yampdf/checkpoints/static-styles/sdks-types.log (tsc exit 0) and sdks-gate.log (validate PASS). — Independent review found no defects. The static Docs build publishes the generated capability catalog locally; both language menus use it; browser draft source remains distinct from native publication and clears on invalid/incomplete edits. The earlier GitHub Bun 1.4.3 Sass worker failure was reproduced and fixed independently by x-98943181; it does not indicate a remaining defect in this slice.

## acceptance

- Run `bun test apps/docs/tests/playground.spec.ts apps/docs/tests/studio-style.spec.ts` to verify local catalog loading, real language logos, draft source switching, invalidation and recovery, without backend requests.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":325697,"agent":"gpt-6.3-astra","at":"2026-12-30T18:43:54.225Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-12b2eadb-all/studio-sdk-export","wallMs":325697}
