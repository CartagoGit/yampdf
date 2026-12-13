---
id: c-8fd23d00
title: "Prepare and certify YamPdf 0.20.1 Git releases"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.22
createdAt: 2026-12-13T18:44:00.378Z
---

# c-8fd23d00 — Prepare and certify YamPdf 0.20.1 Git releases

## goal

Prepare and certify the exact YamPdf 0.20.1 pre-alpha patch with the existing Git-only release process.

## why

The tagged v0.20.0 baseline now has fixes for Preview source visibility, inspected physical PDF geometry, CSS stylesheet origins, and release preparation and packaging. The Release Engine plans a pre-alpha patch. Regenerate after the held archive fix lands and review source, manifests, changes and installed artifacts on the exact candidate.

## non-goals

- Advance the public lifecycle stage, publish packages to any registry, attach files to GitHub Releases, or deploy Pages or production.

## slices

- global_gate: none

### S1 — Prepare and certify the deterministic pre-alpha patch
- **Status**: pending
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/yampdf/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: e2e
- **Decisions**: Recompute from the current origin/develop and verified v0.20.0 baseline after x-9a9f3d73. Use Release Engine preparation without prerelease overrides. Record the exact source and exact generated tree; preserve the Git baseline and registry map until normal reconciliation. Run the existing offline candidate package and smoke. Use the validated develop-to-main promotion flow only after exact hosted CI has succeeded. Generate reciprocal Git tags and releases from the recorded patch and reconcile develop in a separate normal receipt unit.
- acceptance:
  - "`bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` agree on project stage and component versions. Two normal preparations in the candidate produce byte-identical tracked changes."
  - "`bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts tools/scripts/package/native-notices.spec.ts --bail`, `bun run typecheck` and `bun run validate` exit 0."
  - "`bun run package` and `bun run smoke` qualify the exact generated slim archive and installed-worker output. Exact hosted certification is required for the candidate and the protected promotion PR before any Git-only release."
- ledger: {"activeMs":303763,"agent":"gpt-6-luna","at":"2026-12-13T18:52:38.763Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-8fd23d00-S1/prepare-prealpha-0-20-1","wallMs":303763}
- shipped-in: `a69083ea10a4`
- criterion-evidence: 2 pass tools/scripts/package/release-metadata.spec.ts @dc6ed33

## acceptance

- `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` agree on project stage and component versions. Two normal preparations in the candidate produce byte-identical tracked changes.
- `bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts tools/scripts/package/native-notices.spec.ts --bail`, `bun run typecheck` and `bun run validate` exit 0.
- `bun run package` and `bun run smoke` qualify the exact generated slim archive and installed-worker output. Exact hosted certification is required for the candidate and the protected promotion PR before any Git-only release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T18:44:08.806Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-8fd23d00-all/work"}
