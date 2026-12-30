---
id: v-72866efb
title: "Check Preview theme tokens and original language artwork in the offline gate"
kind: perf
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T19:19:22.209Z
---

# v-72866efb — Check Preview theme tokens and original language artwork in the offline gate

## goal

Catch palette, interactive icon and language artwork regressions before running Docker, renderer and projection tests.

## why

GitHub Preview jobs 163498181734 and 163503139980 reached a deterministic theme assertion several minutes after setup. The relevant tests need only source files and Bun.

## non-goals

- No reduced browser coverage, workflow bypass or changes to the certified release.

## slices

- global_gate: none

### S1 — Run dependency-free visual contracts during local validation
- **Status**: review
- **Files**: `tools/scripts/validate/validate.script.ts`, `apps/preview/tests/design.spec.ts`, `new:apps/preview/tests/design-tokens.spec.ts`
- **Gate**: type
- **Decisions**: Extract existing source-only cases without duplication, reuse the canonical SVG contract and bound failed diagnostic output. Keep native browser fixtures in their own test file.
- acceptance:
  - "Run `bun run validate` and `bun run typecheck` and check a known bad profile token fails without native browser or toolbox setup."
  - "Run `bun test apps/preview/tests/design-tokens.spec.ts libs/app-shell/tests/language-icons.spec.ts` offline and verify the full design suite still exercises the same tests."
- shipped-in: `c7807fb96836`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and `bun run typecheck` and check a known bad profile token fails without native browser or toolbox setup.
- Run `bun test apps/preview/tests/design-tokens.spec.ts libs/app-shell/tests/language-icons.spec.ts` offline and verify the full design suite still exercises the same tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":257324,"agent":"gpt-6.3-astra","at":"2026-12-30T19:19:31.080Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/v-72866efb-all/theme-gate","wallMs":985324}
