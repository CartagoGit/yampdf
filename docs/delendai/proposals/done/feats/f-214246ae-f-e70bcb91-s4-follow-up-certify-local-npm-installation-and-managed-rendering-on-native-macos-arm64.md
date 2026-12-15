---
id: f-214246ae
title: "f-e70bcb91 S4 follow-up: Certify local npm installation and managed rendering on native macOS ARM64"
kind: feat
status: done
type: proposal
track: distribution
date: 2026-12-13
follows: f-e70bcb91 S4
shipped-in:
  - "14bdca8010e1"
---

# f-214246ae — f-e70bcb91 S4 follow-up: Certify local npm installation and managed rendering on native macOS ARM64

## goal

Meet the criteria mai-code-2-flash found unmet in f-e70bcb91 S4:

- `bun run typecheck` and `bun run validate` pass and the browser proof executes with the default macOS sandbox policy.: hosted run 48955820789: macOS ARM64 local npm and managed-render smoke passed, but `Verify native startup failure cleanup` failed at engine_startup_spec.rs:155 with `Os { code: 35, kind: WouldBlock, message: "Resource temporarily unavailable" }`; the macOS Preview step was skipped.

## why

The review of f-e70bcb91 S4 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-e70bcb91: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Certify local npm installation and managed rendering on native macOS ARM64
- **Status**: done
- **Files**: `.github/workflows/native-consumer.yml`, `product/yampdf/core/toolchain/chrome-headless-shell.json`, `product/yampdf/core/build.rs`, `product/yampdf/core/src/engine/engine_toolchain.rs`, `tools/scripts/package/managed-renderer-smoke.script.ts`, `tools/scripts/package/npm-native-smoke.script.ts`, `tools/scripts/rust/chrome-toolchain.spec.ts`, `tools/scripts/rust/engine-process.helper.ts`, `docs/engine-management.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun run typecheck` and `bun run validate` pass and the browser proof executes with the default macOS sandbox policy. — proven by tools/scripts/rust/chrome-toolchain.spec.ts"
- shipped-in: `14bdca8010e1`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 14bdca8010e1, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 1/1: (1) Ran in G62 at shipped-in after bun install --frozen-lockfile: bun run typecheck exit0, bun run validate PASS exit0, and the named proof vehicle `bun test tools… — Gate e2e satisfied: typecheck0, validate PASS, named proof spec2/2. Candidate14bdca8010e1 verified ancestor of G62 HEAD. The slice pins the chrome-headless-shell toolchain, threads it through build.rs and engine_toolchain.rs and updates both managed-renderer and npm-native smokes plus the engine-management docs.

## acceptance

- `bun run typecheck` and `bun run validate` pass and the browser proof executes with the default macOS sandbox policy.
