---
id: r-28ea5d22
title: "r-29021364 S6 follow-up: Correlate Preview test reloads with the owned CDP navigation"
kind: refactor
status: review
type: proposal
track: preview
date: 2026-12-11
follows: r-29021364 S6
---

# r-28ea5d22 — r-29021364 S6 follow-up: Correlate Preview test reloads with the owned CDP navigation

## goal

Deliver r-29021364 S6, which was added while r-29021364 was in review:

- `bun test apps/preview/tests/browser.spec.ts --bail` exercises top-frame target and loader ownership through actual reload flows, rejects stale, bootstrap-race and detached events, and preserves real PDF, preset, Less source and image evidence.: S6 was added while r-29021364 was in review
- `bun test apps/preview/tests/design.spec.ts --bail` exercises owned page and stylesheet reload at 1280 by 640 and 390 by 844 with exact current navigation and reachable controls.: S6 was added while r-29021364 was in review
- `bun test apps/preview/tests/preview.spec.ts --bail`, `bun run typecheck` and `bun run validate` exit zero.: S6 was added while r-29021364 was in review

## why

A proposal in review never returns to work: r-29021364 S6 is delegated here (follow-up), so the rest of r-29021364 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening r-29021364: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Correlate Preview test reloads with the owned CDP navigation
- **Status**: pending
- **Files**: `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/devtools-browser.helper.ts`, `apps/preview/tests/devtools-target.helper.ts`, `new:apps/preview/tests/navigation-ownership.helper.ts`, `new:apps/preview/tests/devtools-browser.helper.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exercises top-frame target and loader ownership through actual reload flows, rejects stale, bootstrap-race and detached events, and preserves real PDF, preset, Less source and image evidence. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/design.spec.ts"
  - "`bun test apps/preview/tests/design.spec.ts --bail` exercises owned page and stylesheet reload at 1280 by 640 and 390 by 844 with exact current navigation and reachable controls. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/design.spec.ts"
  - "`bun test apps/preview/tests/preview.spec.ts --bail`, `bun run typecheck` and `bun run validate` exit zero. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/design.spec.ts"
  - "`bun test apps/preview/tests/devtools-browser.helper.spec.ts --bail` proves a stalled renderer cannot consume the long evaluation timeout during owned navigation initialization and detach rejects pending commands promptly."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @1c82797
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @1c82797
- criterion-evidence: 3 fail apps/preview/tests/preview.spec.ts @1c82797
- criterion-evidence: 4 fail apps/preview/tests/devtools-browser.helper.spec.ts @1c82797
- ledger: {"activeMs":51985,"agent":"gpt-6.2-sol","at":"2026-12-11T19:00:00.985Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/r-28ea5d22-S1/bound-owned-preview-navigation","wallMs":51985}
- shipped-in: `0ce459efb65c`

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail` exercises top-frame target and loader ownership through actual reload flows, rejects stale, bootstrap-race and detached events, and preserves real PDF, preset, Less source and image evidence.
- `bun test apps/preview/tests/design.spec.ts --bail` exercises owned page and stylesheet reload at 1280 by 640 and 390 by 844 with exact current navigation and reachable controls.
- `bun test apps/preview/tests/preview.spec.ts --bail`, `bun run typecheck` and `bun run validate` exit zero.
- `bun test apps/preview/tests/browser.spec.ts --bail` exercises top-frame target and loader ownership through actual reload flows, rejects stale, bootstrap-race and detached events, and preserves real PDF, preset, Less source and image evidence. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/design.spec.ts
- `bun test apps/preview/tests/design.spec.ts --bail` exercises owned page and stylesheet reload at 1280 by 640 and 390 by 844 with exact current navigation and reachable controls. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/design.spec.ts
- `bun test apps/preview/tests/preview.spec.ts --bail`, `bun run typecheck` and `bun run validate` exit zero. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/design.spec.ts
- `bun test apps/preview/tests/devtools-browser.helper.spec.ts --bail` proves a stalled renderer cannot consume the long evaluation timeout during owned navigation initialization and detach rejects pending commands promptly.
