---
id: x-11b467fe
title: "x-75ce0120 S1 follow-up: Exclude verified release preparation from changelog history and regenerate the candidate notes"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-13
follows: x-75ce0120 S1
---

# x-11b467fe — x-75ce0120 S1 follow-up: Exclude verified release preparation from changelog history and regenerate the candidate notes

## goal

Meet the criteria mai-code-2-flash found unmet in x-75ce0120 S1:

- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves genuine changes survive, a historical preparation-only commit is excluded, and a similar subject with production-source edits remains visible.: Ran once; 10 tests ran, then a version never decreases, even if the manifest carries a newer one failed after 5194 ms with git ls-tree -r --name-only db04fa860e652b2824775e9f20919e8832ad69b1 -- bindings/lib. The suite bailed before the project-changelog cases ran, so the named criterion did not exit 0.

## why

The review of x-75ce0120 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-75ce0120: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Exclude verified release preparation from changelog history and regenerate the candidate notes
- **Status**: review
- **Files**: `tools/scripts/release/engine/project-changelog.service.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`, `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves genuine changes survive, a historical preparation-only commit is excluded, and a similar subject with production-source edits remains visible. — proven by tools/scripts/release/engine/tests/project-changelog.spec.ts"
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/project-changelog.spec.ts @6f92cb9
- ledger: {"activeMs":64464,"agent":"gpt-6-luna","at":"2026-12-14T08:51:42.464Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-11b467fe-S1/refresh-exact-release-notes","wallMs":64464}
- shipped-in: `2f929ee3c173`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/project-changelog.spec.ts @6f92cb9

## acceptance

- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves genuine changes survive, a historical preparation-only commit is excluded, and a similar subject with production-source edits remains visible.
