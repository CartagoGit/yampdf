---
id: r-869cd491
title: "Route local Cargo builds and checks through bounded owned target caches"
kind: refactor
status: review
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
- **Status**: review
- **Files**: `new:tools/scripts/rust/cargo-cache.service.ts`, `new:tools/scripts/rust/cargo-cache.spec.ts`, `tools/scripts/rust/build.script.ts`, `tools/scripts/rust/fixtures.script.ts`, `tools/scripts/rust/parity.script.ts`, `tools/scripts/fixtures/image-corpus.script.ts`
- **Gate**: type
- **Decisions**: Reuse the existing repository cache service and its ownership/lock/process rules. Derive a stable fingerprint from the locked core inputs, toolchain identity, platform, profile and relevant Cargo arguments. Keep the currently expected canonical artifact paths by atomically publishing only declared outputs there after successful Cargo completion; cached target trees remain under the owned cache namespace. Mark the exact target active for the Cargo child lifetime, mark inactive in finally, and run bounded pruning at successful and failed normal command completion.
- acceptance:
  - "`bun x vitest run --root tools scripts/rust/cargo-cache.spec.ts` proves equivalent invocations reuse a fingerprint, changed inputs or profile get distinct targets, the Cargo process is marked active, and failures release ownership and invoke safe pruning."
  - "`bun run build` reuses an owned target while preserving product/yampdf/core/target/release/libyampdf.so and its declared artifact path; failed builds do not publish partial canonical outputs."
  - "`bun run test:fixtures` runs against an owned target, cleans obsolete eligible marked targets automatically, and preserves active, current, unmarked, unsafe and uncertain targets."
  - "`bun run test:parity` passes with the same canonical lib/worker paths used by existing consumers and records no duplicate or unowned target directories."
- shipped-in: `3baa2984c1bd`
- ledger: {"activeMs":568675,"agent":"gpt-6.2-sol","at":"2026-12-28T06:17:29.675Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/r-869cd491-S1/route-local-cargo-builds-and-checks-through","wallMs":1438675}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `bun x vitest run --root tools scripts/rust/cargo-cache.spec.ts` proves equivalent invocations reuse a fingerprint, changed inputs or profile get distinct targets, the Cargo process is marked active, and failures release ownership and invoke safe pruning.
- `bun run build` reuses an owned target while preserving product/yampdf/core/target/release/libyampdf.so and its declared artifact path; failed builds do not publish partial canonical outputs.
- `bun run test:fixtures` runs against an owned target, cleans obsolete eligible marked targets automatically, and preserves active, current, unmarked, unsafe and uncertain targets.
- `bun run test:parity` passes with the same canonical lib/worker paths used by existing consumers and records no duplicate or unowned target directories.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-20T13:30:17.421Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/r-869cd491-all-G2/work"}
