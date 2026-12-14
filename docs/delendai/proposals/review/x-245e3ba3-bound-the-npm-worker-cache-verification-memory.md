---
id: x-245e3ba3
title: "Bound the npm worker cache verification memory"
kind: fix
status: review
type: proposal
track: product
date: 2026-12-14
delendai-version: 0.4.22
createdAt: 2026-12-14T00:16:29.285Z
---

# x-245e3ba3 — Bound the npm worker cache verification memory

## goal

Keep warm worker integrity verification within a fixed-size read buffer as native release assets grow.

## why

The Node and Bun SDK synchronously verifies every cached release worker. It currently allocates and reads a buffer as large as the entire worker on each verification, up to 64 MiB, before hashing. Streaming fixed-size chunks preserves exact byte and digest checks while reducing transient buffer memory.

## non-goals

- Memoizing worker integrity checks or changing the native worker or published download layout.

## slices

- global_gate: none

### S1 — Hash cached worker files in fixed-size chunks
- **Status**: review
- **Files**: `product/yampdf/bindings/ts/src/worker-download.service.ts`, `product/yampdf/bindings/ts/test/worker-provision.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the open descriptor and preserve regular-file, identity, executable-mode, exact length and SHA-256 verification. Check a multi-chunk fixture with valid and corrupted tail bytes and capture warm verification memory against the previous buffer strategy.
- acceptance:
  - "`bun test product/yampdf/bindings/ts/test/worker-provision.spec.ts --bail` proves existing cache and download integrity behavior plus valid and corrupted multi-chunk assets."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `24190d4d9208`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun test product/yampdf/bindings/ts/test/worker-provision.spec.ts --bail` proves existing cache and download integrity behavior plus valid and corrupted multi-chunk assets.
- `bun run typecheck` and `bun run validate` pass.
