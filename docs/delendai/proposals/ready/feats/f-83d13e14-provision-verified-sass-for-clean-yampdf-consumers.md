---
id: f-83d13e14
title: "Provision verified Sass for clean YamPdf consumers"
kind: feat
status: ready
type: proposal
track: distribution
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T03:18:29.433Z
---

# f-83d13e14 — Provision verified Sass for clean YamPdf consumers

## goal

Compile Sass and SCSS in a fresh supported package installation using a checksum-verified runtime provisioned only when needed.

## why

Exact public yampdf 0.11.4 plus its verified Linux x64 glibc worker outside the repository successfully emitted a CSS-only PDF with an extracted styling marker. The equivalent SCSS render failed with COMPILE_FAILED because packaged Sass was unavailable. The same SCSS input succeeded in the development workspace, which confirmed the previous positive run was tooling-assisted and did not qualify consumer provisioning.

## non-goals

- Requiring a toolbox or source checkout at runtime, bundling every platform in the npm SDK, treating plain CSS as Sass-qualified, or publishing to any registry as part of implementation.

## slices

- global_gate: none

### S1 — Define exact compiler targets, provenance and lazy offline resolution
- **Status**: pending
- **Files**: `product/yampdf/core/src/styles/styles_service.rs`, `new:libs/native/sass-assets.service.ts`, `new:tools/scripts/package/sass-assets.script.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Reuse the product's managed runtime cache and worker manifest conventions where they express the same policy. Resolve explicit compiler overrides separately. Define reviewed target support and official Dart Sass/runtime hashes and licenses for each admitted platform. Download only the selected compiler on first Sass use, keep plain CSS independent, verify size and digest before use, and support verified prewarming plus a precise offline error. Distinguish unsupported native targets from absent cached bytes. Do not assume Linux glibc, musl, macOS and Windows share one Dart runtime.
- acceptance:
  - "`bun run validate` and `bun run typecheck` exit 0 and the focused fixture verifies exact target policy, atomic cache behavior and no download for plain CSS."

### S2 — Qualify an exact slim package with real styled output outside the checkout
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `tools/scripts/package/npm-native-smoke.script.ts`, `tools/scripts/package/consumer-runtime-smoke.script.ts`, `.github/workflows/native-consumer.yml`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/package/npm-native-smoke.script.ts` proves clean external-workspace CSS plus SCSS and Sass on independently verified targets, checks extracted content and rendered style, exercises invalid syntax, and uses the verified warm compiler offline."

## acceptance

- `bun run validate` and `bun run typecheck` exit 0 and the focused fixture verifies exact target policy, atomic cache behavior and no download for plain CSS.
- `bun tools/scripts/package/npm-native-smoke.script.ts` proves clean external-workspace CSS plus SCSS and Sass on independently verified targets, checks extracted content and rendered style, exercises invalid syntax, and uses the verified warm compiler offline.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T03:18:42.710Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-83d13e14-all-G2/work"}
