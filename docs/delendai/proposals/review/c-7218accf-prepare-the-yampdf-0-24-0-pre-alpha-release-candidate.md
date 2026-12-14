---
id: c-7218accf
title: "Prepare the YamPdf 0.24.0 pre-alpha release candidate"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T15:12:18.171Z
---

# c-7218accf — Prepare the YamPdf 0.24.0 pre-alpha release candidate

## goal

Generate deterministic release and changelog metadata for the exact integrated candidate with the first Benchmarks Studio release, versioned Preview and SDK fixes.

## why

The isolated Release Engine rehearsal from d209cb3410786b84f98293f283d527af6bf5fca0 calculated 0.24.0 pre-alpha and 11 component versions. Apply the same mechanism to the final integrated candidate, preserving historical registry receipts and validating the prepared SHA before promotion.

## non-goals

- Changing lifecycle stages or publishing to package registries.
- Creating tags, opening a promotion or updating GitHub Releases before successful certification of the exact corresponding commit.

## slices

- global_gate: none

### S1 — Generate and validate the prepared candidate with linked changelogs
- **Status**: review
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/yampdf/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Recompute against the final clean integrated source through the Release Engine. Require identical patches across two runs, preserve previously recorded public registry receipts and leave lifecycle unchanged. The separate canonical promotion requires successful all-surface certification for the exact resulting commit.
- acceptance:
  - "`bun tools/scripts/release/engine/prepare.script.ts --json` produces byte-identical tracked changes when repeated and preserves historical registry receipts."
  - "`bun run validate` and `bun run typecheck` pass against the prepared tree."
  - "`bun test tools/scripts/release/engine/tests --bail` verifies deterministic metadata, exact candidate gates and registry policy."
- ledger: {"activeMs":140296,"agent":"gpt-6-luna","at":"2026-12-14T15:23:23.296Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-7218accf-S1/prepare-0-24-0","wallMs":140296}
- shipped-in: `21bbf52fce50`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun tools/scripts/release/engine/prepare.script.ts --json` produces byte-identical tracked changes when repeated and preserves historical registry receipts.
- `bun run validate` and `bun run typecheck` pass against the prepared tree.
- `bun test tools/scripts/release/engine/tests --bail` verifies deterministic metadata, exact candidate gates and registry policy.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T15:12:23.040Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-7218accf-all-G2/prepare-0-24-0"}
