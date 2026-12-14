---
id: f-d144132e
title: "f-e70bcb91 S5 follow-up: Certify local npm installation and managed rendering on native macOS Intel"
kind: feat
status: done
type: proposal
track: distribution
date: 2026-12-13
follows: f-e70bcb91 S5
shipped-in:
  - "14bdca8010e1"
---

# f-d144132e — f-e70bcb91 S5 follow-up: Certify local npm installation and managed rendering on native macOS Intel

## goal

Meet the criteria mai-code-2-flash found unmet in f-e70bcb91 S5:

- `bun run typecheck` and `bun run validate` pass and the browser proof executes with the default macOS sandbox policy.: hosted run 48955820789: macOS Intel local npm and managed-render smoke passed, but `Verify native startup failure cleanup` failed at engine_startup_spec.rs:155 with `Os { code: 35, kind: WouldBlock, message: "Resource temporarily unavailable" }`; the macOS Preview step was skipped.

## why

The review of f-e70bcb91 S5 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-e70bcb91: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Certify local npm installation and managed rendering on native macOS Intel
- **Status**: done
- **Files**: `.github/workflows/native-consumer.yml`, `product/yampdf/core/toolchain/chrome-headless-shell.json`, `product/yampdf/core/build.rs`, `product/yampdf/core/src/engine/engine_toolchain.rs`, `tools/scripts/rust/chrome-toolchain.spec.ts`, `docs/engine-management.md`, `docs/packaging.md`, `docs/planning/support-matrix.json`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun run typecheck` and `bun run validate` pass and the browser proof executes with the default macOS sandbox policy. — proven by tools/scripts/rust/chrome-toolchain.spec.ts"
- shipped-in: `14bdca8010e1`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 14bdca8010e1, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 1/1: (1) Ran in G62 at shipped-in (14bdca8010e1 verified ancestor): bun run typecheck exit0, bun run validate PASS exit0, and the named proof vehicle `bun test tools/sc… — Gate e2e satisfied: typecheck0, validate PASS, named proof spec2/2 at the current G62 tree (re-run after the sibling verdicts landed — same results). Candidate14bdca8010e1 verified ancestor of G62 HEAD. This slice shares the delivery commit with f-214246ae S1 (approved earlier in this unit) but carries its own doc set (engine-management, packaging, support-matrix).

## acceptance

- `bun run typecheck` and `bun run validate` pass and the browser proof executes with the default macOS sandbox policy.
