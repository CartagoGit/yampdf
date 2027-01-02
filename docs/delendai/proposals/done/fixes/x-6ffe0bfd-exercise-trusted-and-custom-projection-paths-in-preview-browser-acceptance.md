---
id: x-6ffe0bfd
title: "Exercise trusted and custom projection paths in Preview browser acceptance"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T09:18:08.324Z
shipped-in:
  - "5a9b1b2548a1626b49aecab4021ed92bc56ba5d4"
---

# x-6ffe0bfd — Exercise trusted and custom projection paths in Preview browser acceptance

## goal

Ensure template viewport acceptance covers trusted drafts and the one-run consent boundary.

## why

GitHub Preview suite 52936069745 expects a custom callback to run automatically after the Y04 hardening. The publication wait cannot succeed.

## non-goals

- Do not weaken the consent policy, extend deadlines or skip viewport cases.

## slices

- global_gate: none

### S1 — Separate trusted browser drafts from untrusted callback acceptance
- **Status**: done
- **DependsOn**: [x-c7ffd20a, x-0878c5c9]
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: type
- **Decisions**: Assert no silent execution and keep real rendered-canvas checks for trusted built-in projection and explicit server projection.
- acceptance:
  - "Run the template/data studio viewport cases in `bun test apps/preview/tests/design.spec.ts` at 1440, 1280 and 390 pixels with the pinned browser."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`."
- shipped-in: `894ec4e7238d`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 5a9b1b2548a1, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) Browser acceptance passed at 1440, 1280, and 390 pixels: 3 pass, 0 fail, with real canvas/publication checks. (2) Draft consent, server projection, typecheck, validate, and diff checks passed; committed outcome 894ec4e7238d. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: draft-consent-acceptance-views.log, types and gate

## acceptance

- Run the template/data studio viewport cases in `bun test apps/preview/tests/design.spec.ts` at 1440, 1280 and 390 pixels with the pinned browser.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":45015,"agent":"gpt-6.3-astra","at":"2026-12-31T09:18:13.826Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-6ffe0bfd-all/draft-consent-acceptance","wallMs":134154189}
