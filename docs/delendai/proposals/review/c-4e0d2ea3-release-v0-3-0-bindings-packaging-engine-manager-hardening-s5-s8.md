---
id: c-4e0d2ea3
title: "Release v0.3.0: bindings, packaging, engine manager, hardening (S5-S8)"
kind: chore
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T07:59:26.749Z
last-transition-id: 4c7a7f09-3975-4520-9de1-30300e38e9a6
last-correlation-id: 4c7a7f09-3975-4520-9de1-30300e38e9a6
last-transition-from: in-progress
last-transition-at: 2026-12-03T08:29:54.782Z
shipped-in:
  - "c2fe68fcb611"
---

# c-4e0d2ea3 — Release v0.3.0: bindings, packaging, engine manager, hardening (S5-S8)

## goal

Third minor per PROJECT-POLICY §2: bump to 0.3.0, changelog for S5 worker+bindings, S6 slim TAR packaging, S7 engine manager, S8 hardening+CI; validated PR develop->main (now with core-suite CI), tag on main, rehydrate develop.

## why

Since 0.2.0: functional TS/Python/PHP bindings over a framed worker transport, Linux x64 slim SDK TAR with install smoke, verified pinned/offline engine manager with negative tests, shared contract fixtures + hardening negatives + real CI core suite. 114 tests. Minor-worthy feature set, still pre-alpha (no registry publication).

## non-goals

- No registry publication (permission-gated)
- No production-readiness claim (contract v0 provisional)

## slices

- global_gate: none

### S1 — Version bump + changelog + release execution
- **Status**: done
- **Files**: `package.json`, `CHANGELOG.md`
- **Gate**: none
- **Decisions**: release.script.ts open/finish with merged-PR guard; CI now runs the real core suite on the PR
- acceptance:
  - "`bun run validate` exits 0 with version 0.3.0 and changelog entry; v0.3.0 tag on origin/main after validated PR (gate+core-suite+ci green) and develop rehydrated"
- shipped-in: `c2fe68fcb611`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at c2fe68fcb611, validate exit 0 and tests 114/114 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g2: validate PASS, package.json 0.3.0, CHANGELOG [0.3.0] entry (S5-S8 honest pre-alpha, no registry publication); PR#4 MERGED w… — release guard (x-e23d4cf2) enforced MERGED+mergeCommit match before tagging; CI sandbox fix x-4520a1f7 approved separately

## acceptance

- `bun run validate` exits 0 with version 0.3.0 and changelog entry; v0.3.0 tag on origin/main after validated PR (gate+core-suite+ci green) and develop rehydrated
