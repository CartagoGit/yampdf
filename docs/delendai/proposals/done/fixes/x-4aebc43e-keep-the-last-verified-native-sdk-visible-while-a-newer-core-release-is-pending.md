---
id: x-4aebc43e
title: "Keep the last verified native SDK visible while a newer core release is pending"
kind: fix
status: done
type: proposal
track: downloads
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T15:54:31.746Z
shipped-in:
  - "9bb48a3fb0d1"
---

# x-4aebc43e — Keep the last verified native SDK visible while a newer core release is pending

## goal

Keep the last verified native C and C++ installer, checksum, platform, and CMake instructions discoverable in Downloads when a newer Git core release lacks a public archive.

## why

The exact v0.52.0 Docs artifact from run 52329349687 presents core 0.17.4 as pending on the four localized native package routes and hides the still-public verified 0.17.3 installer. Registry package pages already distinguish the current Git release from the last verified public installation.

## non-goals

- Publishing a native archive, accepting an older archive as certification of a newer core, changing the alpha admission gate, or deploying Docs.

## slices

- global_gate: none

### S1 — Project an independently verified prior native installer in the bilingual Downloads views
- **Status**: done
- **DependsOn**: [x-8863ada6]
- **Files**: `libs/package-downloads/native-distribution.service.ts`, `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Derive the last verified archive from the existing native publication receipts and exact version identity. Reuse archive validation and CMake command generation. Expose the historical installation and current release availability independently, so the public matrix still requires an exact current archive.
- acceptance:
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` with valid, mismatched and unavailable native receipts, including bilingual C and C++ cards and detail pages."
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts` and preserve exact current-release admission."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `9bb48a3fb0d1`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- follow-up: x-0eccd289
- criterion-evidence: 1 pass libs/package-downloads/tests/downloads-cli.spec.ts,apps/docs/tests/downloads.spec.ts @aac6e3e
- criterion-evidence: 2 pass tools/scripts/package/public-distribution-matrix.spec.ts @aac6e3e
- review-log: requested_changes by gpt-6-luna — Reviewed exact implementation merge 17e98d01da2adf2d07212c1efd46b8301f141608 and ran the requested suites (29/29 and 14/14), bun run typecheck, and bun run validate. Receipt selection and public admission hold; the requested coverage of bilingual native overview cards is missing.; unmet: Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` with valid, mismatched and unavailable native receipts, including bilingual C and C++ cards and detail pages. => The suite verifies the bilingual C and C++ detail pages at apps/docs/tests/downloads.spec.ts:91-114, but it does not assert the historical installer version on any overview card. The overview assertions at lines 133-139 only check generic card markup and a detail link. Add assertions for the historical installer version on English and Spanish C and C++ cards while keeping the current core status pending.

## acceptance

- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts` with valid, mismatched and unavailable native receipts, including bilingual C and C++ cards and detail pages.
- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts` and preserve exact current-release admission.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":479000,"agent":"gpt-6.2-sol","at":"2026-12-28T15:54:38.187Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-4aebc43e-all/keep-public-native-downloads-visible","wallMs":479000}
