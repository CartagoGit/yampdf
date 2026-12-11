---
id: r-95adccf5
title: "Place YamPdf libraries under one product directory"
kind: refactor
status: ready
type: proposal
track: general
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T23:28:35.055Z
---

# r-95adccf5 — Place YamPdf libraries under one product directory

## goal

Move the Rust core and published adapters below product/yampdf while preserving public names, versions, native ABI and packaged archive paths.

## why

The repository policy originally kept the published libraries at the root for compatibility. The owner now wants a single product directory alongside apps, shared libraries and tooling. Active Cargo, Docker, CI, packaging and documentation references must migrate together to avoid broken checkouts or distributables.

## non-goals

- No public API, package-name, version, license or registry change.
- No copy of the Rust core, binding implementation, fixture corpus or branding.
- No rewrite of immutable historical proposal/release records.

## slices

- global_gate: none

### S1 — Read and compare release layouts at each revision
- **Status**: pending
- **Files**: `tools/scripts/release/engine/fingerprint.service.ts`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/surface.analyzer.ts`, `new:tools/scripts/release/engine/tests/path-migration.spec.ts`
- **Gate**: e2e
- **Decisions**: Resolve the component registry from the target and each historical revision. Preserve API symbol source identity and normalize only the product source prefix during fingerprint comparison. Current on-disk development paths remain as they are until the atomic move.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/path-migration.spec.ts --bail` proves that identical content moved beneath product/yampdf keeps its historical release fingerprints and a later true feature is classified normally."
  - "`bun test tools/scripts/release/engine/tests/ --bail` and `bun run validate` exit 0."

## acceptance

- `bun test tools/scripts/release/engine/tests/path-migration.spec.ts --bail` proves that identical content moved beneath product/yampdf keeps its historical release fingerprints and a later true feature is classified normally.
- `bun test tools/scripts/release/engine/tests/ --bail` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-10T23:28:38.366Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/r-95adccf5-all/product-library-layout"}
