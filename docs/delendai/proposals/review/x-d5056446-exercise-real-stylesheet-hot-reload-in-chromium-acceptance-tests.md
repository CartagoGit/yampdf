---
id: x-d5056446
title: "Exercise real stylesheet hot reload in Chromium acceptance tests"
kind: fix
status: review
type: proposal
track: product
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T09:28:00.492Z
---

# x-d5056446 — Exercise real stylesheet hot reload in Chromium acceptance tests

## goal

Keep the browser acceptance scenarios exercising actual stylesheet updates while preserving generated-output deduplication and exact Preview session state.

## why

After x-ab96735f landed at 456722bb, acceptance still expected page navigation after only mutating the SCSS modification timestamp. The rebuild now intentionally suppresses a reload when the compiled asset identities are unchanged. The pinned Chromium design scenario timed out at stylesheet navigation, while a changed declaration with identical fixture setup and timeouts reloaded desktop and mobile and applied its expected computed value. The browser suite uses the same timestamp-only trigger in five other places covering image quality, current and previous PDF publication, viewport state, and repeat preset identity.

## non-goals

- Change production reload or artifact identity semantics
- Change browser, test or operation deadlines
- Change the SDK compiler fixture or generated code

## slices

- global_gate: none

### S1 — Change stylesheet output and restore fixture bytes in browser cases
- **Status**: review
- **Files**: `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `new:apps/preview/tests/preview-stylesheet.fixture.ts`
- **Gate**: e2e
- **Decisions**: Share one test-only fixture which captures the original stylesheet bytes and timestamps before the first change. Each call writes distinct emitted CSS by changing a harmless custom property. Restore exact bytes and timestamps in finally. Keep existing browser ownership, navigation, PDF, editor and preset assertions. Verify that both viewports apply the newly published CSS value. A timestamp-only update may rebuild but keeps unchanged output and should not request client reload.
- acceptance:
  - "Run `bun test apps/preview/tests/ --test-name-pattern "owned page reload and stylesheet reload" --timeout 60000 --bail` on pinned Chromium. Both design viewport sizes apply the emitted marker and preserve the editor draft and controls with their effective deadlines unchanged."
  - "Run `bun test apps/preview/tests/ --test-name-pattern "hot reload restores image quality|hot reload restores current finals|remains nonblank through tabs, templates, reload and hot reload|CSS hot reload preserves repeat preset identity" --timeout 60000 --bail`. The Browser suite retains empty-editor image settings, current and newer drafts, prior final bytes, viewport canvas, selected preset identity and legacy custom presets after genuine stylesheet rebuilds."
  - "Run the existing hosted Preview command `bun test apps/preview/tests/ --timeout 60000` with the pinned Bun and Chrome toolchain. The stylesheet bytes after tests match the checked-in source and the shared checkout remains clean."
- ledger: {"activeMs":127004,"agent":"gpt-6.2-sol","at":"2026-12-13T09:34:30.004Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-d5056446-S1/exercise-real-stylesheet-hot-reload-in-chromium","wallMs":127004}
- shipped-in: `fe6c8989b617`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test apps/preview/tests/ --test-name-pattern "owned page reload and stylesheet reload" --timeout 60000 --bail` on pinned Chromium. Both design viewport sizes apply the emitted marker and preserve the editor draft and controls with their effective deadlines unchanged.
- Run `bun test apps/preview/tests/ --test-name-pattern "hot reload restores image quality|hot reload restores current finals|remains nonblank through tabs, templates, reload and hot reload|CSS hot reload preserves repeat preset identity" --timeout 60000 --bail`. The Browser suite retains empty-editor image settings, current and newer drafts, prior final bytes, viewport canvas, selected preset identity and legacy custom presets after genuine stylesheet rebuilds.
- Run the existing hosted Preview command `bun test apps/preview/tests/ --timeout 60000` with the pinned Bun and Chrome toolchain. The stylesheet bytes after tests match the checked-in source and the shared checkout remains clean.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T09:28:09.628Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-d5056446-all/work"}
