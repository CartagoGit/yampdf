---
id: c-ed465c53
title: "Prepare the next certified pre-alpha release for Go, NuGet and Maven Central"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T23:34:24.971Z
---

# c-ed465c53 — Prepare the next certified pre-alpha release for Go, NuGet and Maven Central

## goal

Prepare the mechanically computed project and component release at the next certified checkpoint, enabling independent ordinary consumer distribution for Go, .NET and Java after their guarded publication lanes land.

## why

Project 0.40.0 has verified npm, Packagist, crates.io and Python distribution receipts. The staged SDK registry gate computes project 0.41.0, Go 0.2.9, .NET 0.2.9 and Java 0.3.2 with core 0.15.0. Exact final plan must include the supported ready publisher source before release preparation.

## non-goals

- No manually chosen component version, lifecycle promotion, tag rewrite, external publication before exact hosted certification, or production deployment.
- Do not change existing immutable npm, Packagist, crates.io or PyPI archives or their historical receipts.

## slices

- global_gate: none

### S1 — Regenerate exact project and component release metadata
- **Status**: review
- **DependsOn**: [f-9b40ec09, f-bc165d55, f-ac54caa2]
- **Files**: `package.json`, `CHANGELOG.md`, `releases/state.json`, `releases/compatibility.json`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/docs/tests/distribution.spec.ts`
- **Gate**: type
- **Decisions**: Regenerate only mechanically computed manifests, changelogs and release state for the exact integrated source. Add specific generated component files to the slice scope after observing the final plan. Require unchanged lifecycle, no blockers, preserved receipts and idempotence; validate and independently review before exact hosted CI and validated develop-to-main promotion. The guarded release finish dispatches only authorized publishers; independently prove public installs and record receipts as follow-up units. Go source S1 f-2925a1b9 is canonical; its S2 public proof needs this release and therefore cannot be a release prerequisite.
- acceptance:
  - "Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts`; verify mechanical version outputs, independent component identities, no blockers and unchanged historical receipts. Rerun prepare and verify no diff."
  - "Run `bun run typecheck`, `bun run validate`, `bun test tools/scripts/release/engine/tests` with relevant publication tests, and `git diff --check`; require independent review and exact hosted certification before promotion."
- ledger: {"activeMs":227752,"agent":"gpt-6.2-sol","at":"2026-12-20T23:40:48.752Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-ed465c53-S1/prepare-041-release","wallMs":227752}
- shipped-in: `5c093448f0ec`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts`; verify mechanical version outputs, independent component identities, no blockers and unchanged historical receipts. Rerun prepare and verify no diff.
- Run `bun run typecheck`, `bun run validate`, `bun test tools/scripts/release/engine/tests` with relevant publication tests, and `git diff --check`; require independent review and exact hosted certification before promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T23:34:30.802Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-ed465c53-all/work"}
