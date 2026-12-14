---
id: x-422fe192
title: "Keep immutable npm publication receipts across moving dist-tags"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T03:22:08.868Z
---

# x-422fe192 — Keep immutable npm publication receipts across moving dist-tags

## goal

Record certified public npm tarballs per version even when the lifecycle channel has moved, while current distribution continues to show the best verified version.

## why

record-npm.script.ts verifies a specific certified tarball but rejects it when the public channel tag no longer points at that version. It stores one publicationReceipts.ts slot, so a newer successful receipt replaces the earlier receipt. A delayed registry reconciliation after a concurrent or later release can lose historical proof even when the older exact tarball remains published.

## non-goals

- Changing npm dist-tags, publishing any packages, or rebuilding historical tarballs.

## slices

- global_gate: none

### S1 — Separate immutable version receipts from mutable channel observations
- **Status**: review
- **Files**: `tools/scripts/release/engine/record-npm.script.ts`, `tools/scripts/release/engine/tests/record-npm.spec.ts`, `releases/state.json`, `apps/docs/src/data/distribution.service.ts`
- **Gate**: type
- **Decisions**: Keep the exact release, successful OIDC job and candidate archive verification. Preserve historical immutable receipts by exact version and keep channel observations separate with their timestamps and monotonic current selection. Migrate the current receipt without discarding it or rewriting its proof. Keep existing consumers explicit about which version the current state refers to. Fail closed on conflicting bytes, version, or release identity. A receipt for an older verifiable tarball must never regress current published version or latest.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/record-npm.spec.ts --bail` proves delayed older receipt after newer same-channel release, exact byte proof, no pointer regression, ledger migration, idempotency and concurrent conflicts."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-npm.spec.ts @8ec80fd
- ledger: {"activeMs":1102549,"agent":"gpt-5.6-luna","at":"2026-12-14T09:35:32.549Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-422fe192-S1/keep-immutable-npm-publication-receipts-across","wallMs":9043549}
- shipped-in: `ff58c6762b3f`
- review-state: in_review
- review-implementer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-npm.spec.ts @8ec80fd

## acceptance

- `bun test tools/scripts/release/engine/tests/record-npm.spec.ts --bail` proves delayed older receipt after newer same-channel release, exact byte proof, no pointer regression, ledger migration, idempotency and concurrent conflicts.
- `bun run typecheck` and `bun run validate` exit 0.
