---
id: x-071c0a98
title: "Pin the published Rust and Python installation guides to their certified source"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T05:02:08.782Z
shipped-in:
  - "e8f1797aa"
---

# x-071c0a98 — Pin the published Rust and Python installation guides to their certified source

## goal

Put exact component source links in public crates.io and PyPI documentation and verify the provider artifacts with the same projection.

## why

The certified v0.48.0 crate README links to the repository landing page and the Python wheel metadata links to tree/main. The alpha documentation gate needs immutable source links and cannot qualify either artifact.

## non-goals

- Do not republish existing versions, move tags, publish to registries or change the language runtime floors.

## slices

- global_gate: none

### S1 — Project and verify immutable links in Rust and Python archives
- **Status**: done
- **Files**: `releases/components.json`, `product/yampdf/core/README.md`, `product/yampdf/bindings/python/README.md`, `tools/scripts/package/npm-package-readme.service.ts`, `new:tools/scripts/package/package-source-link.service.ts`, `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`, `tools/scripts/release/engine/alpha-public-documentation.service.ts`, `tools/scripts/release/engine/tests/alpha-public-documentation.spec.ts`
- **Gate**: type
- **Decisions**: Project the exact component commit only in release staging, reuse the npm pinning mechanism, and require the certified Python README in the wheel and source distribution plus the SDK project URL. Validate the projected README in the admitted crate and public archive. Keep historical artifact verification compatible.
- acceptance:
  - "Run `bun test tools/scripts/package/registry-candidate.spec.ts tools/scripts/release/engine/tests/alpha-public-documentation.spec.ts` with exact and altered Rust and Python documentation artifacts."
  - "Build and inspect both Python distribution archives and a Cargo package in the shared toolbox. Verify the Release Engine independently versions changed package documentation using `bun run release:plan -- --json`. Run `bun run validate`."
- shipped-in: `077a0e28f177`
- ledger: {"activeMs":238646,"agent":"gpt-6.2-sol","at":"2026-12-28T05:12:17.646Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-071c0a98-S1/pin-the-published-rust-and-python-installation","wallMs":238646}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/registry-candidate.spec.ts,tools/scripts/release/engine/tests/alpha-public-documentation.spec.ts @fe1d856
- review-log: approved by gpt-6-luna — verified at e8f1797aa, validate exit 0 and tests 39/42 claimed, no recorded run cited; acceptance 2/2: (1) Focused suites reproduced exact and modified package source checks. The recorded combined run was 39 passed, 3 skipped, 0 failed; the two skips are optional Ma… (2) The exact-commit Docker proof records no network, a verified Cargo crate plus Python wheel and sdist SHA-256/size identities. Docker Python builder tests passe…

## acceptance

- Run `bun test tools/scripts/package/registry-candidate.spec.ts tools/scripts/release/engine/tests/alpha-public-documentation.spec.ts` with exact and altered Rust and Python documentation artifacts.
- Build and inspect both Python distribution archives and a Cargo package in the shared toolbox. Verify the Release Engine independently versions changed package documentation using `bun run release:plan -- --json`. Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T05:02:16.723Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-071c0a98-all/pin-rust-python-sdk-guides"}
