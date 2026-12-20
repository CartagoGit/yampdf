---
id: r-869cd491
title: "Route local Cargo builds and checks through bounded owned target caches"
kind: refactor
status: ready
type: proposal
track: general
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T13:30:10.957Z
---

# r-869cd491 — Route local Cargo builds and checks through bounded owned target caches

## goal

Make ordinary local Cargo test, build and parity commands reuse a bounded fingerprinted target cache and clean obsolete owned targets automatically while preserving stable artifact paths.

## why

The core target reached 23 GiB, including about 21 GiB of debug and 0.5 GiB of signing outputs; the obsolete debug/signing entries were removed after confirming no active process, while the actual release worker was preserved. x-f5d1eadf now provides the owned marker, fingerprint target identity, process/lock-aware inventory and pruning service. Local Cargo entrypoints still bypass it, so normal builds recreate unbounded target data.

## non-goals

- Do not add another cache ownership or pruning mechanism; reuse tools/scripts/cache/repository-cache.service.ts.
- Do not change release candidate/native package artifact retention or Preview browser fixture lifecycle.
- Do not remove or rename canonical product/yampdf/core/target/release artifact paths used by packages and bindings.
- Do not remove active targets, unmarked data, current outputs or data whose process ownership is uncertain.
- Do not add timers, daemons, manual cleanup steps or external publication.

## slices

- global_gate: none

### S1 — Use bounded owned target caches for local Cargo build and test commands
- **Status**: pending
- **Files**: `new:tools/scripts/rust/cargo-cache.service.ts`, `new:tools/scripts/rust/cargo-cache.script.ts`, `new:tools/scripts/rust/cargo-cache.spec.ts`, `tools/scripts/ci/rust-all-targets.script.ts`, `tools/scripts/ci/rust-all-targets.spec.ts`, `tools/scripts/rust/build.script.ts`, `tools/scripts/rust/fixtures.script.ts`, `tools/scripts/rust/parity.script.ts`, `tools/scripts/rust/planner-parity.script.ts`, `tools/scripts/rust/pdf-parity.script.ts`, `tools/scripts/rust/worker-parity.script.ts`, `tools/scripts/rust/engine-parity.script.ts`, `tools/scripts/engine/fetch-engine.script.ts`, `tools/scripts/fixtures/image-corpus.script.ts`, `libs/native/native.helper.ts`, `libs/native/worker.helper.ts`, `docs/repository-cache-lifecycle.md`
- **Gate**: type
- **Decisions**: Reuse the current private repository-cache ownership marker, cache inventory, stable kernel locks, process snapshots and pruning service. Share only clean tracked Rust inputs in a Linux checkout with flock and an owned exact source/toolchain/platform/profile identity. Cargo keeps feature variants fingerprinted under the same serialized target root and debug/release profiles in distinct subdirectories. Build output publication stays inside the cache lock and atomically replaces declared files at existing product/yampdf/core/target paths only after successful Cargo completion. A failed command cannot publish partial outputs. Dirty inputs, unsupported platforms, custom CARGO_TARGET_DIR and unsafe/unmarked cache roots retain the existing unshared Cargo fallback. Route ordinary build/parity/engine/image-corpus commands and native lazy library/worker/engine builds through one wrapper; keep package, candidate, signing and registry flows excluded.
- acceptance:
  - "`bun test tools/scripts/rust/cargo-cache.spec.ts tools/scripts/ci/rust-all-targets.spec.ts --bail` proves equivalent clean inputs reuse an owned target, changed Rust/toolchain/platform/profile inputs select the correct target or canonical profile subdirectory, child ownership stays active for the whole Cargo+publish lifetime, failed builds leave existing canonical artifacts intact, and dirty/unsupported/custom-target/unsafe cache inputs fall back without adoption."
  - "`bun run build`, `bun run test:fixtures`, and `bun run test:parity` pass while all declared library, worker and engine consumers keep using product/yampdf/core/target paths; image corpus generation uses the same bounded target path and no unowned target directories are introduced."
  - "Lazy library, worker and engine builds from libs/native use the same runner, preserve configured timeout/cancellation and process cleanup, and do not publish partial outputs; `bun run test:worker` and `bun run test:engine` pass."
  - "`bun run typecheck` and `bun run validate` pass; repository-cache lifecycle docs describe supported Linux reuse and the existing platform/dirty-input fallback without changing package/signing cache behavior."

## acceptance

- `bun test tools/scripts/rust/cargo-cache.spec.ts tools/scripts/ci/rust-all-targets.spec.ts --bail` proves equivalent clean inputs reuse an owned target, changed Rust/toolchain/platform/profile inputs select the correct target or canonical profile subdirectory, child ownership stays active for the whole Cargo+publish lifetime, failed builds leave existing canonical artifacts intact, and dirty/unsupported/custom-target/unsafe cache inputs fall back without adoption.
- `bun run build`, `bun run test:fixtures`, and `bun run test:parity` pass while all declared library, worker and engine consumers keep using product/yampdf/core/target paths; image corpus generation uses the same bounded target path and no unowned target directories are introduced.
- Lazy library, worker and engine builds from libs/native use the same runner, preserve configured timeout/cancellation and process cleanup, and do not publish partial outputs; `bun run test:worker` and `bun run test:engine` pass.
- `bun run typecheck` and `bun run validate` pass; repository-cache lifecycle docs describe supported Linux reuse and the existing platform/dirty-input fallback without changing package/signing cache behavior.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-20T13:30:17.421Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/r-869cd491-all-G2/work"}
