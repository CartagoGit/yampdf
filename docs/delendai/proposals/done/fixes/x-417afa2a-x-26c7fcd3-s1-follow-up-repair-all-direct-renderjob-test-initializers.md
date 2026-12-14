---
id: x-417afa2a
title: "x-26c7fcd3 S1 follow-up: Repair all direct RenderJob test initializers"
kind: fix
status: done
type: proposal
track: ci
date: 2026-12-13
follows: x-26c7fcd3 S1
shipped-in:
  - "ecc9b50e63bb"
---

# x-417afa2a — x-26c7fcd3 S1 follow-up: Repair all direct RenderJob test initializers

## goal

Meet the criteria mai-code-2-flash found unmet in x-26c7fcd3 S1:

- `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0.: the literal command fails with `manifest path core/Cargo.toml does not exist` (renamed under product/yampdf/core); cargo check --locked --all-targets on product/yampdf/core/Cargo.toml exited 0
- `cargo test --release --test render_stage_spec --manifest-path core/Cargo.toml -- --test-threads=1` exits 0 and proves head staging remains structural.: the literal command fails on the same removed core/Cargo.toml path; the real-path run passed10/10
- `cargo test --release --test render_stage_structural_spec --manifest-path core/Cargo.toml -- --test-threads=1` exits 0 after the initializer adopts the contract-owned default.: the literal command fails on the same removed core/Cargo.toml path; the real-path run passed5/5

## why

The review of x-26c7fcd3 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-26c7fcd3: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Repair all direct RenderJob test initializers
- **Status**: done
- **Files**: `product/yampdf/core/tests/render_stage_spec.rs`, `product/yampdf/core/tests/render_stage_structural_spec.rs`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` exits 0."
  - "`cargo test --locked --release --test render_stage_spec --manifest-path product/yampdf/core/Cargo.toml -- --test-threads=1` exits 0 and proves head staging remains structural."
  - "`cargo test --locked --release --test render_stage_structural_spec --manifest-path product/yampdf/core/Cargo.toml -- --test-threads=1` exits 0 and proves the structural initializer uses the contract-owned default."
- shipped-in: `ecc9b50e63bb`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at ecc9b50e63bb, validate exit 0 and tests 15/15 claimed, no recorded run cited; acceptance 3/3: (1) ran once in the review worktree: exit 0, "Finished `dev` profile ... in 19.28s", no warnings or errors; the two test files declare every RenderJob field, inclu… (2) ran once: exit 0, "test result: ok. 10 passed; 0 failed", including a_header_is_not_a_head, the_styles_reach_a_head_in_capitals, the_styles_reach_a_head_with_a… (3) ran once: exit 0, "test result: ok. 5 passed; 0 failed"; the initializer at product/yampdf/core/tests/render_stage_structural_spec.rs:16-29 sets image_optimiza… — Gate is type; the three commands ran once each, all exit 0. Only the two test initializers and no production code changed in scope.

## acceptance

- `cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` exits 0.
- `cargo test --locked --release --test render_stage_spec --manifest-path product/yampdf/core/Cargo.toml -- --test-threads=1` exits 0 and proves head staging remains structural.
- `cargo test --locked --release --test render_stage_structural_spec --manifest-path product/yampdf/core/Cargo.toml -- --test-threads=1` exits 0 and proves the structural initializer uses the contract-owned default.
