---
id: f-f3b98c63
title: "f-171c4e8c S2 follow-up: Select the best published npm lifecycle as latest"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-13
follows: f-171c4e8c S2
shipped-in:
  - "78f46e484bf9fa79fd156f56c8c746b73c41e58b"
---

# f-f3b98c63 — f-171c4e8c S2 follow-up: Select the best published npm lifecycle as latest

## goal

Deliver f-171c4e8c S2, which was added while f-171c4e8c was in review:

- `bun test tools/scripts/package/npm-release.spec.ts --bail` proves lifecycle priority, version ordering, bootstrap exclusion and idempotent retry planning.: S2 was added while f-171c4e8c was in review

## why

A proposal in review never returns to work: f-171c4e8c S2 is delegated here (follow-up), so the rest of f-171c4e8c is judged as delivered and this work is queued in ready.

## non-goals

- Reopening f-171c4e8c: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Select the best published npm lifecycle as latest
- **Status**: done
- **Files**: `.github/workflows/publish-npm.yml`, `tools/scripts/package/npm-release.script.ts`, `tools/scripts/package/npm-release.spec.ts`, `docs/distribution.md`, `docs/delendai/PROJECT-POLICY.md`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/package/npm-release.spec.ts --bail` proves lifecycle priority, version ordering, bootstrap exclusion and idempotent retry planning. — proven by tools/scripts/package/npm-release.spec.ts"
- criterion-evidence: 1 pass tools/scripts/package/npm-release.spec.ts @a563104
- ledger: {"activeMs":78008,"agent":"gpt-6-luna","at":"2026-12-13T23:51:19.008Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-f3b98c63-S1/npm-latest-channel","wallMs":78008}
- shipped-in: `78f46e484bf9`
- criterion-evidence: 1 pass tools/scripts/package/npm-release.spec.ts @a563104
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 pass tools/scripts/package/npm-release.spec.ts @a563104
- criterion-evidence: 1 pass tools/scripts/package/npm-release.spec.ts @a563104
- review-log: approved by deepseek-v4.1-flash — verified at 78f46e484bf9, validate exit 0 and tests 14/14 claimed, no recorded run cited; acceptance 1/1: (1) Ran once; exit 0, 14 passed, 0 failed, including lifecycle/tag ordering, bootstrap exclusion, npm confirmation windows and resumable idempotent retry planning. — Approved f-f3b98c63 S1 at 78f46e484bf9: the npm-release spec passed 14/14 with exit 0.

## acceptance

- `bun test tools/scripts/package/npm-release.spec.ts --bail` proves lifecycle priority, version ordering, bootstrap exclusion and idempotent retry planning.
