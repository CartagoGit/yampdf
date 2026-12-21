---
id: c-5be2b21a
title: "Prepare the next certified pre-alpha release for corrected Java Maven publication"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T00:42:04.959Z
---

# c-5be2b21a — Prepare the next certified pre-alpha release for corrected Java Maven publication

## goal

Prepare the mechanically computed project and independent Java SDK patch after strict Javadoc candidate correction and accurate Maven metadata, retaining public package evidence from 0.41.0.

## why

Project 0.41.0 exact Go0.2.9 public receipt is canonical. Maven Java0.3.2 candidate run50699935163 failed strict Javadoc before uploading anything. Corrected Java source and package metadata plan project0.42.0, Java0.3.3, pre-alpha, zero blockers. NuGet0.2.9 run50699919096 must finish its existing authorized publication before another main promotion. NuGet0.2.9 was actually uploaded, publicly indexed, restored, signature-verified and recovered without a second upload, canonical receipt a80b1bfe. No active prior publication now blocks main promotion.

## non-goals

- No hand-written component version, lifecycle promotion, tag rewrite, publication of failed immutable Java0.3.2, or production deployment.
- Do not change existing immutable npm, Packagist, crates.io, PyPI or Go public evidence. Preserve complete NuGet public receipt if available before preparation.

## slices

- global_gate: none

### S1 — Regenerate exact project and component release metadata
- **Status**: review
- **DependsOn**: [c-ed465c53, c-826ce8cd, x-77ddb55f, f-2925a1b9, x-5166f8cf]
- **Files**: `package.json`, `CHANGELOG.md`, `releases/state.json`, `releases/compatibility.json`, `product/yampdf/bindings/java/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Regenerate mechanically computed exact version manifests, changelogs and release state for latest integrated reviewed source. Verify no blockers, same lifecycle, unchanged historical receipts and idempotence; amend only actual generated file scope. Require exact hosted certification and validated promotion. Do not change main while previous authorized NuGet workflow is publishing or validating public consumer. The new certified Maven flow dispatches Java0.3.3 only after promotion, then record actual public receipt separately.
- acceptance:
  - "Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts`; verify mechanical version outputs, independent component identities, no blockers and unchanged historical receipts. Rerun prepare and verify no diff."
  - "Run `bun run typecheck`, `bun run validate`, `bun test tools/scripts/release/engine/tests` with relevant publication tests, and `git diff --check`; require independent review and exact hosted certification before promotion."
- shipped-in: `025f2c6b93bd`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts`; verify mechanical version outputs, independent component identities, no blockers and unchanged historical receipts. Rerun prepare and verify no diff.
- Run `bun run typecheck`, `bun run validate`, `bun test tools/scripts/release/engine/tests` with relevant publication tests, and `git diff --check`; require independent review and exact hosted certification before promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":751142,"agent":"gpt-6.2-sol","at":"2026-12-21T00:42:12.443Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-5be2b21a-all/nuget-indexing-recovery","wallMs":751142}
