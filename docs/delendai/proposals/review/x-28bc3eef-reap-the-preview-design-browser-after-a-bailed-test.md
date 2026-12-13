---
id: x-28bc3eef
title: "Reap the Preview design browser after a bailed test"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T22:45:37.618Z
---

# x-28bc3eef — Reap the Preview design browser after a bailed test

## goal

Ensure that the Preview design suite releases the browser process group and profile on every completed test, including an assertion failure under Bun --bail.

## why

The controlled x-27b3e86e design assertion failed as intended but left headless Chromium and five children alive after the test runner exited and the unit retired. A minimal Bun 1.4.3 control shows afterEach and test finally run with --bail while afterAll is skipped. The orphan interfered with a second suite sharing the engine executable path.

## non-goals

- Change application behavior, browser sandbox policy, or release workflow
- Terminate processes owned by other test suites

## slices

- global_gate: none

### S1 — Clean up each design case and retain the suite fallback
- **Status**: review
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse the existing owned process group and profile cleanup. Run it at test scope, retain idempotent suite teardown, and clear handles only after capturing resources. Preserve server reuse only where no child process can outlive a bailed test. Avoid new dependencies.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` proves all existing three viewports still pass."
  - "`bun test apps/preview/tests/design.spec.ts --test-name-pattern '1280px template/data studio is operable' --timeout 120000 --bail` with the historical 150px minimum reintroduced in the isolated 160px pressure block fails at templateToolbarUnderPressure and leaves zero browser processes or profiles owned by the invocation; verify the native test can run afterward."
  - "`bun run validate` and `bun run typecheck` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @356383d
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @356383d
- ledger: {"activeMs":106087,"agent":"gpt-6.2-sol","at":"2026-12-13T12:13:01.087Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-28bc3eef-S1-G3/reap-the-preview-design-browser-after-a-bailed","wallMs":106087}
- shipped-in: `dbd18ff9e4e5`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @356383d
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @356383d

## acceptance

- `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` proves all existing three viewports still pass.
- `bun test apps/preview/tests/design.spec.ts --test-name-pattern '1280px template/data studio is operable' --timeout 120000 --bail` with the historical 150px minimum reintroduced in the isolated 160px pressure block fails at templateToolbarUnderPressure and leaves zero browser processes or profiles owned by the invocation; verify the native test can run afterward.
- `bun run validate` and `bun run typecheck` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T22:45:51.102Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-28bc3eef-all/work"}
