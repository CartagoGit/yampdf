---
id: x-92e1c857
title: "Close Preview browser fixtures before a failing test can bail out"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T01:36:49.279Z
---

# x-92e1c857 — Close Preview browser fixtures before a failing test can bail out

## goal

Prevent failed row projection checks from orphaning headless browsers, local servers and owned profiles.

## why

A focused Bun bail reproduction runs finally and afterEach but skips afterAll. Ten orphaned Chromium profiles previously held a delivered worktree open.

## non-goals

- Do not target unrelated browsers, change runtime sandbox policy or perform a blanket cache purge.

## slices

- global_gate: none

### S1 — Own browser and server until teardown even on the first failure
- **Status**: review
- **DependsOn**: [f-a008a146]
- **Files**: `apps/preview/tests/data-variant-preview.browser.spec.ts`, `apps/preview/tests/devtools-browser.helper.ts`, `apps/preview/tests/devtools-browser.helper.spec.ts`
- **Gate**: type
- **Decisions**: Use per-test resource ownership and an isolated failing child test. Check both exit and profile cleanup. Preserve the existing process ownership boundaries.
- acceptance:
  - "Run `bun test apps/preview/tests/devtools-browser.helper.spec.ts apps/preview/tests/data-variant-preview.browser.spec.ts --bail` and demonstrate that a failed nested test closes its owned resources before exit."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `f24fcf85aa43`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/devtools-browser.helper.spec.ts apps/preview/tests/data-variant-preview.browser.spec.ts --bail` and demonstrate that a failed nested test closes its owned resources before exit.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":217388,"agent":"gpt-6.3-astra","at":"2026-12-31T01:36:55.020Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-92e1c857-all/bail-cleanup","wallMs":217388}
