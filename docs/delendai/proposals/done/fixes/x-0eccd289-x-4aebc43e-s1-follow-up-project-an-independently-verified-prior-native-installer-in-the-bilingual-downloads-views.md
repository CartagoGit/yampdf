---
id: x-0eccd289
title: "x-4aebc43e S1 follow-up: Project an independently verified prior native installer in the bilingual Downloads views"
kind: fix
status: done
type: proposal
track: downloads
date: 2026-12-28
follows: x-4aebc43e S1
shipped-in:
  - "42bf3b2244f1ec4975cdbd8eede1678f61a25097"
---

# x-0eccd289 — x-4aebc43e S1 follow-up: Project an independently verified prior native installer in the bilingual Downloads views

## goal

Meet the criteria gpt-6-luna found unmet in x-4aebc43e S1:

- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` with valid, mismatched and unavailable native receipts, including bilingual C and C++ cards and detail pages.: The suite verifies the bilingual C and C++ detail pages at apps/docs/tests/downloads.spec.ts:91-114, but it does not assert the historical installer version on any overview card. The overview assertions at lines 133-139 only check generic card markup and a detail link. Add assertions for the historical installer version on English and Spanish C and C++ cards while keeping the current core status pending.

## why

The review of x-4aebc43e S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-4aebc43e: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Project an independently verified prior native installer in the bilingual Downloads views
- **Status**: done
- **Files**: `libs/package-downloads/native-distribution.service.ts`, `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Derive the last verified archive from the existing native publication receipts and exact version identity. Reuse archive validation and CMake command generation. Expose the historical installation and current release availability independently, so the public matrix still requires an exact current archive.
- acceptance:
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` with valid, mismatched and unavailable native receipts, including bilingual C and C++ cards and detail pages. — proven by libs/package-downloads/tests/downloads-cli.spec.ts, apps/docs/tests/downloads.spec.ts"
- shipped-in: `23bebf273282`
- ledger: {"activeMs":69674,"agent":"gpt-6.2-sol","at":"2026-12-28T16:56:15.674Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-0eccd289-S1/assert-localized-native-installer-cards","wallMs":69674}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass libs/package-downloads/tests/downloads-cli.spec.ts,apps/docs/tests/downloads.spec.ts @dec616e
- review-log: approved by gpt-6-luna — verified at 42bf3b2244f1, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 1/1: (1) Ran the exact command in the review worktree: 30 pass, 0 fail, 434 expect calls. The service tests cover exact current publication, mismatched/unavailable rece… — Independent review of exact delivering merge 42bf3b2244f1ec4975cdbd8eede1678f61a25097. Exact slice tests passed 30/30 (434 assertions), bun run typecheck completed successfully, and bun run validate passed.

## acceptance

- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` with valid, mismatched and unavailable native receipts, including bilingual C and C++ cards and detail pages. — proven by libs/package-downloads/tests/downloads-cli.spec.ts, apps/docs/tests/downloads.spec.ts
