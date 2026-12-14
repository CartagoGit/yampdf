---
id: c-e731036e
title: "Prepare the YamPdf 0.27.0 pre-alpha release candidate"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:03:32.911Z
---

# c-e731036e — Prepare the YamPdf 0.27.0 pre-alpha release candidate

## goal

Generate deterministic release notes, aligned compatibility and exact promotion inputs for the next mechanical pre-alpha release.

## why

The verified native save now publishes a complete file atomically from private staging and the Composer project has an ordinary repository-root package identity. The Release Engine plans a pre-alpha project minor with a core patch and aligned consumer component patches. PHP first-use provisioning needs the exact publicly certified native worker release.

## non-goals

- Register or publish the PHP package or other registries awaiting first-publication authorization.
- Change the pre-alpha lifecycle stage or upload an unverified artifact.
- Move the pending PHP worker provider ahead of the certified native core release it consumes.

## slices

- global_gate: none

### S1 — Prepare the exact project and component release metadata
- **Status**: review
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use the existing release engine against the current integrated revision. Preserve registry receipts and annotated component links. Prove an exact idempotent rerun, then run all applicable exact revision hosted promotion checks. Release GitHub and authorized npm only through the canonical workflows. Prepare the downstream PHP source manifest adoption after the exact worker assets are certified and available.
- acceptance:
  - "`bun tools/scripts/release/engine/prepare.script.ts --json` produces byte-identical tracked changes when repeated and preserves official receipt history."
  - "`bun run validate` and `bun run typecheck` pass against the prepared tree."
  - "`bun test tools/scripts/release/engine/tests --bail` verifies deterministic metadata, exact candidate gates, and registry policy."
- shipped-in: `c94e92c9a03c`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun tools/scripts/release/engine/prepare.script.ts --json` produces byte-identical tracked changes when repeated and preserves official receipt history.
- `bun run validate` and `bun run typecheck` pass against the prepared tree.
- `bun test tools/scripts/release/engine/tests --bail` verifies deterministic metadata, exact candidate gates, and registry policy.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1216016,"agent":"gpt-6-luna","at":"2026-12-14T20:03:37.802Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/c-e731036e-all-G2/prepare-0-27-0-prealpha","wallMs":5546016}
