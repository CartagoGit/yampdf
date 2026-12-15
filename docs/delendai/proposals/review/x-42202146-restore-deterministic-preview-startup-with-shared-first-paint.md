---
id: x-42202146
title: "Restore deterministic Preview startup with shared first paint"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T01:38:19.107Z
---

# x-42202146 — Restore deterministic Preview startup with shared first paint

## goal

Restore the previously certified Preview controller entrypoint while retaining the shared server-rendered brand shell.

## why

The additional animation-frame and dynamic import before starting the controller allow the completed page to accept interactions too early. The hosted Preview certification shows missing control bindings and draft-only template output after the change.

## non-goals

- Restore duplicate branding markup, eagerly load optional editor tools, or relax release certification.

## slices

- global_gate: none

### S1 — Restore normal controller module startup
- **Status**: review
- **Files**: `apps/preview/src/client/app.ui.tsx`, `apps/preview/tests/editor.spec.ts`, `CHANGELOG.md`, `apps/preview/CHANGELOG.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/preview/tests/preview.spec.ts apps/preview/tests/browser.spec.ts apps/preview/tests/performance.spec.ts --test-name-pattern="serves bundled modules|S4 measurement rail|server-down state|Fit Document|archive alias portability" --timeout 120000` for the reproduced failures."
  - "Run `bun test apps/preview/tests/editor.spec.ts --bail` for the thin entrypoint contract."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice and compare the generated 0.28.0 and Preview entries."
- criterion-evidence: 1 fail apps/preview/tests/preview.spec.ts @3a776a7
- criterion-evidence: 2 pass apps/preview/tests/editor.spec.ts @3a776a7
- ledger: {"activeMs":535676,"agent":"gpt-6-luna","at":"2026-12-15T02:12:50.676Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-42202146-S1/deterministic-preview-startup","wallMs":1902676}
- shipped-in: `2f1e684258f3`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 fail apps/preview/tests/preview.spec.ts @3a776a7
- criterion-evidence: 2 pass apps/preview/tests/editor.spec.ts @3a776a7

## acceptance

- Run `bun test apps/preview/tests/preview.spec.ts apps/preview/tests/browser.spec.ts apps/preview/tests/performance.spec.ts --test-name-pattern="serves bundled modules|S4 measurement rail|server-down state|Fit Document|archive alias portability" --timeout 120000` for the reproduced failures.
- Run `bun test apps/preview/tests/editor.spec.ts --bail` for the thin entrypoint contract.
- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice and compare the generated 0.28.0 and Preview entries.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T01:38:27.799Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-42202146-all-G2/work"}
