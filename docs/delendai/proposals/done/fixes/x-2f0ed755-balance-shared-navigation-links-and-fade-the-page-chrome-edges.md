---
id: x-2f0ed755
title: "Balance shared navigation links and fade the page chrome edges"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:22:37.149Z
shipped-in:
  - "4695714edb2ba725323dee89647802aa693d24c6"
---

# x-2f0ed755 — Balance shared navigation links and fade the page chrome edges

## goal

Give shared navigation links equal widths with usable padding and soften the header and footer edges without affecting controls.

## why

Unequal link widths and abrupt chrome edges interrupt navigation across localized site surfaces.

## non-goals

- Changing destinations, labels, or the mobile drawer footer.

## slices

- global_gate: none

### S1 — Use equal navigation tracks and fade the background layers
- **Status**: done
- **Files**: `libs/app-shell/_workspace-navigation.scss`, `libs/app-shell/_chrome.scss`, `apps/docs/tests/site-shell.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun test apps/docs/tests/site-shell.spec.ts` to verify equal link widths and background fades at 961, 1024, 1280, 1440, and mobile widths in all four locales, plus stable header height at 320px and 390px across destinations."
- shipped-in: `4695714edb2b`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 4695714edb2b, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) Typecheck and validate passed for matching TypeScript source. (2) Chromium site-shell suite: 3/3 tests, 281 assertions. Verified equal target widths, chrome fades, narrow mobile header height and localized destinations in a f… — Reviewed the shipped change and current CI workflow. Rechecked production sources and focused suites on 57664d890. Retained local test results. No public mutation.

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run `bun test apps/docs/tests/site-shell.spec.ts` to verify equal link widths and background fades at 961, 1024, 1280, 1440, and mobile widths in all four locales, plus stable header height at 320px and 390px across destinations.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":580046,"agent":"gpt-6.2-sol","at":"2026-12-30T22:22:44.954Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-2f0ed755-all/shared-navigation-spacing","wallMs":580046}
