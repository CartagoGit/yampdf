---
id: c-d0ebb822
title: "Release v0.4.0: preview inspector (S9) — roadmap S0-S9 complete on main"
kind: chore
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T09:17:48.196Z
last-transition-id: 9a7f9630-1226-4671-800d-46c942b6aff0
last-correlation-id: 9a7f9630-1226-4671-800d-46c942b6aff0
last-transition-from: in-progress
last-transition-at: 2026-12-03T09:24:01.833Z
---

# c-d0ebb822 — Release v0.4.0: preview inspector (S9) — roadmap S0-S9 complete on main

## goal

Fourth minor per PROJECT-POLICY §2: bump to 0.4.0, changelog for the S9 preview inspector, validated PR develop->main (gate+core-suite+ci), tag on main, rehydrate develop. Main then reflects the complete committed roadmap S0-S9.

## why

Since 0.3.0: S9 preview inspector landed (localhost tool, real PDF + qpdf measurements + explicit save, en/es + light/dark brand themes per policy §4), independently reviewed with live API verification. Roadmap S0-S9 all done; still pre-alpha, no registry publication.

## non-goals

- No registry publication (owner-gated)
- No production-readiness claim (contract v0 provisional)

## slices

- global_gate: none

### S1 — Version bump + changelog + release execution
- **Status**: review
- **Files**: `package.json`, `CHANGELOG.md`
- **Gate**: none
- **Decisions**: release.script.ts open/finish with merged-PR guard
- acceptance:
  - "`bun run validate` exits 0 with version 0.4.0 and changelog entry; v0.4.0 tag on origin/main after validated PR (gate+core-suite+ci green) and develop rehydrated"
- shipped-in: `65fa284690c9`
- review-state: in_review
- review-implementer: qwen-4-max

## acceptance

- `bun run validate` exits 0 with version 0.4.0 and changelog entry; v0.4.0 tag on origin/main after validated PR (gate+core-suite+ci green) and develop rehydrated
