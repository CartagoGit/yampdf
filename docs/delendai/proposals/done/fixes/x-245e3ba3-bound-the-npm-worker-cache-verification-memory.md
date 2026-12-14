---
id: x-245e3ba3
title: "Bound the npm worker cache verification memory"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-14
delendai-version: 0.4.22
createdAt: 2026-12-14T00:16:29.285Z
shipped-in:
  - "24190d4d9208"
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
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/src/worker-download.service.ts`, `product/yampdf/bindings/ts/test/worker-provision.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the open descriptor and preserve regular-file, identity, executable-mode, exact length and SHA-256 verification. Check a multi-chunk fixture with valid and corrupted tail bytes and capture warm verification memory against the previous buffer strategy.
- acceptance:
  - "`bun test product/yampdf/bindings/ts/test/worker-provision.spec.ts --bail` proves existing cache and download integrity behavior plus valid and corrupted multi-chunk assets."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `24190d4d9208`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 24190d4d9208, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 2/2: (1) Ran it once in the review worktree at delivery 24190d4d9208: exit 0, 8 pass / 0 fail in 327ms. The run covers the existing integrity behaviors (canonical asset… (2) Ran each once in the review worktree: bun run typecheck (bun x tsc --noEmit) exit 0; bun run validate exit 0 with validate: PASS and 40/40 checks ok. — gate type; chunked SHA-256 verification keeps the open-descriptor reuse and regular-file/identity/mode/length checks (decisions); spec 8/8, tsc clean, validate 40/40

## acceptance

- `bun test product/yampdf/bindings/ts/test/worker-provision.spec.ts --bail` proves existing cache and download integrity behavior plus valid and corrupted multi-chunk assets.
- `bun run typecheck` and `bun run validate` pass.
