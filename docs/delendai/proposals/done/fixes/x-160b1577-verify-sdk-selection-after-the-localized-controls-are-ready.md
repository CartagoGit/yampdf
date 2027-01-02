---
id: x-160b1577
title: "Verify SDK selection after the localized controls are ready"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T11:08:56.525Z
shipped-in:
  - "7596dd61ce9e466bd68c6a227ab5724c00aba61b"
---

# x-160b1577 — Verify SDK selection after the localized controls are ready

## goal

Wait for the requested document and enhanced controls before asserting SDK state.

## why

Actions 52736744647 and 52736625383 observed the initial choices before locale hydration.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Share the bounded document readiness probe
- **Status**: done
- **DependsOn**: [x-1885165a]
- **Files**: `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/tests/browser-fixture.helper.ts`
- **Gate**: type
- **Decisions**: Hold the controls request in a deterministic regression case. Preserve the final exact SDK assertion.
- acceptance:
  - "Run `bun test apps/docs/tests/site-shell.spec.ts` and verify desktop and phone navigation in all apps."
- shipped-in: `835e67dc13bd`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 7596dd61ce9e, validate exit 0 and tests 88/88 claimed, no recorded run cited; acceptance 1/1: (1) fade-docs.log and g14-gate.log: 88 tests pass, 1 unrelated WASM test skipped, 0 fail; site-shell desktop and phone navigation passed across apps. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: fade-docs.log (unrelated skipped WASM excluded), g14-gate.log

## acceptance

- Run `bun test apps/docs/tests/site-shell.spec.ts` and verify desktop and phone navigation in all apps.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":71432,"agent":"gpt-6.3-astra","at":"2026-12-30T11:09:04.061Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-160b1577-all/localized-controls","wallMs":764432}
