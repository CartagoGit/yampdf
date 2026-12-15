---
id: c-5453734a
title: "Prepare the YamPdf 0.31.0 pre-alpha release candidate"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T16:02:40.569Z
---

# c-5453734a — Prepare the YamPdf 0.31.0 pre-alpha release candidate

## goal

Prepare the versions and traceable changelogs mechanically from the last protected release and the exact independently reviewed develop source.

## why

Project v0.30.0 and npm 0.12.0 are public. The dry-run computes v0.31.0 pre-alpha and TypeScript 0.13.0. The stable checkpoint includes independent proofs for repeat validation, the PDF-only response, and catalog behavior across the bindings. The protected release baseline, adopted PHP worker and existing npm receipt must remain intact.

## non-goals

- Change lifecycle stage or select package versions by hand.
- Create public tags, publish a package, change production settings, or deploy as part of preparing the candidate.

## slices

- global_gate: none

### S1 — Generate and verify the mechanical pre-alpha candidate
- **Status**: review
- **DependsOn**: [x-d9182d83 S1, c-4cdd829a S1]
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: none
- **Decisions**: Recompute the plan from the exact integration source before stamping versions. Use the existing Release Engine; preserve prior publication receipts and Composer adoption. Exact hosted certification is required for subsequent promotion.
- acceptance:
  - "Run `bun run release:plan --json` on the exact candidate base. Verify the plan derives 0.31.0 pre-alpha, identifies component bumps and anchors them to the last protected release."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on that source. Confirm byte-idempotence, project/component changelog entries, consistent version manifests and unchanged existing public registry receipts."
  - "Run `bun run validate` and `bun test tools/scripts/release/engine/tests --bail`. Verify the protected promotion gate and the Composer adopted worker compatibility using the existing evidence paths."
- ledger: {"activeMs":59946,"agent":"gpt-6-luna","at":"2026-12-15T16:08:48.946Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-5453734a-S1/prepare-0-31-prealpha-candidate","wallMs":59946}
- shipped-in: `3645c35defed`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- Run `bun run release:plan --json` on the exact candidate base. Verify the plan derives 0.31.0 pre-alpha, identifies component bumps and anchors them to the last protected release.
- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice on that source. Confirm byte-idempotence, project/component changelog entries, consistent version manifests and unchanged existing public registry receipts.
- Run `bun run validate` and `bun test tools/scripts/release/engine/tests --bail`. Verify the protected promotion gate and the Composer adopted worker compatibility using the existing evidence paths.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T16:02:51.815Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-5453734a-all-G2/work"}
