---
id: x-2e45e567
title: "x-961d663e S1 follow-up: Assert saved file identity with the platform canonical path"
kind: fix
status: ready
type: proposal
track: distribution
date: 2026-12-12
follows: x-961d663e S1
---

# x-2e45e567 — x-961d663e S1 follow-up: Assert saved file identity with the platform canonical path

## goal

Meet the criteria gpt-5.6-luna found unmet in x-961d663e S1:

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` passes with a private temp alias and on exact Linux ARM64, macOS ARM64 and Windows x64 hosted source.: the local Linux run passes (1 passed 0 failed at today's develop head), but there is no recorded hosted evidence for the corrected candidate be593f5dd70d: the proposal documents only the pre-correction macOS run 48860263295 on 7de5674d, and the repository's recent workflow runs contain no run for the delivery branch. The decisions require rerunning the three hosted jobs (Linux ARM64, macOS ARM64, Windows x64) on the corrected candidate before recording platform proof

## why

The review of x-961d663e S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-961d663e: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Assert saved file identity with the platform canonical path
- **Status**: pending
- **Files**: `product/yampdf/core/tests/worker_contract_spec.rs`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` passes with a private temp alias and on exact Linux ARM64, macOS ARM64 and Windows x64 hosted source. — proven by a spec `delendai work deliver` runs"

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec spawned_worker_runs_pdf_only_operations_without_a_browser_or_sass_runtime -- --test-threads=1` passes with a private temp alias and on exact Linux ARM64, macOS ARM64 and Windows x64 hosted source.
