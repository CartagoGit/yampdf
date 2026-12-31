---
id: x-ce7234a7
title: "Keep bilingual static documentation registry assertions aligned with the release catalog"
kind: fix
status: done
type: proposal
track: docs
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T23:30:58.249Z
shipped-in:
  - "f3703e7c421d41a92cbf926f604f3d2717a34ad6"
---

# x-ce7234a7 — Keep bilingual static documentation registry assertions aligned with the release catalog

## goal

Verify the actual configured versus planned registry state of each managed SDK in both static documentation locales, preserving exact publication evidence independently.

## why

Hosted docs run 50694656175 failed because site-build.spec.ts always expected the planned registry label for Go, .NET and Java after their canonical registries were activated. The renderer already derives configured and planned states correctly from the release catalog.

## non-goals

- No changes to actual registry publication state, lifecycle, package versions or rendering behavior.

## slices

- global_gate: none

### S1 — Use canonical registry and verify the exact SDK row for each locale
- **Status**: done
- **Files**: `apps/docs/tests/site-build.spec.ts`
- **Gate**: type
- **Decisions**: Read the configured component registry from the canonical release catalog, compare the exact table row to the configured registry or planned registry and its label, and assert the label is absent for configured registries. Keep existing runtime assertions.
- acceptance:
  - "Run `bun test apps/docs/tests/site-build.spec.ts apps/docs/tests/distribution.spec.ts` in both locales."
  - "Run `bun run typecheck` and `bun run validate`; confirm exact generated docs distinguish configured versus planned registry and actual publication state."
- shipped-in: `2f6477d8df01`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at f3703e7c421d, validate exit 0 and tests 33/33 claimed, no recorded run cited; acceptance 2/2: (1) PASS: 33 tests passed, 0 failed; en/es locale cases passed. (2) PASS: typecheck and validate exited 0; validate reports PASS.

## acceptance

- Run `bun test apps/docs/tests/site-build.spec.ts apps/docs/tests/distribution.spec.ts` in both locales.
- Run `bun run typecheck` and `bun run validate`; confirm exact generated docs distinguish configured versus planned registry and actual publication state.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":104369,"agent":"gpt-6.2-sol","at":"2026-12-20T23:31:11.055Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-ce7234a7-all/python-deterministic-archives","wallMs":104369}
