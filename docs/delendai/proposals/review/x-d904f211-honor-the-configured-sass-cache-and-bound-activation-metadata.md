---
id: x-d904f211
title: "Honor the configured Sass cache and bound activation metadata"
kind: fix
status: review
type: proposal
track: security
date: 2026-12-14
delendai-version: 0.4.22
createdAt: 2026-12-14T08:16:33.914Z
---

# x-d904f211 — Honor the configured Sass cache and bound activation metadata

## goal

Use the same explicit platform cache path through each worker projection and admit only bounded regular activation records.

## why

The Linux Sass resolver reads XDG_CACHE_HOME but the shared worker policy drops it. The Sass activation verifier currently reads the entire activation record before validating its contents. Both behaviors are observable in the existing code independently of enterprise proxy support.

## non-goals

- Change the default offline semantics in this slice.
- Expand proxy or certificate propagation without controlled integration evidence.
- Claim support for additional target platforms.

## slices

- global_gate: none

### S1 — Propagate the platform cache and bound every activation read
- **Status**: review
- **Files**: `product/yampdf/core/toolchain/worker-environment.json`, `product/yampdf/core/src/styles/sass_provision_service.rs`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `product/yampdf/bindings/php/src/WorkerEnvironmentConstant.php`, `product/yampdf/bindings/python/src/yampdf/worker_environment_constant.py`, `docs/planning/05-runtime-security.md`
- **Gate**: type
- **Decisions**: Honor an absolute XDG_CACHE_HOME on Linux via the canonical worker environment only. Generated language projections must agree with the integrated generator (amend files to include Go, Java and .NET only if their shared generator has landed when this unit starts). Retain private cache ownership, atomic activation and integrity checks. Read the activation record through a small explicit bound and reject non-regular or symlinked entries with fixture-based evidence. No unbounded allocations in the activation reader.
- acceptance:
  - "`bun tools/scripts/bindings/worker-environment.script.ts --check` and `bun test product/yampdf/bindings/ts/test/distribution.test.ts --bail` verify projected worker keys and the explicit cache setting."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml sass_provision_service` proves absolute XDG/fallback and rejects oversized and non-regular activation metadata while preserving usable verified cache behavior."
  - "`bun run validate` and `bun run typecheck` exit 0."
- ledger: {"activeMs":295410,"agent":"gpt-6-luna","at":"2026-12-14T10:01:07.410Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-d904f211-S1/honor-the-configured-sass-cache-and-bound","wallMs":295410}
- shipped-in: `a102c303dc29`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun tools/scripts/bindings/worker-environment.script.ts --check` and `bun test product/yampdf/bindings/ts/test/distribution.test.ts --bail` verify projected worker keys and the explicit cache setting.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml sass_provision_service` proves absolute XDG/fallback and rejects oversized and non-regular activation metadata while preserving usable verified cache behavior.
- `bun run validate` and `bun run typecheck` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T08:16:38.638Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-d904f211-all-G2/sass-cache-activation"}
