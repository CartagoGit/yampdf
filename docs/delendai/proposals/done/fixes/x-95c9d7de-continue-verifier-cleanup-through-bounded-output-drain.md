---
id: x-95c9d7de
title: "Continue verifier cleanup through bounded output drain"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T06:14:12.214Z
shipped-in:
  - "ec53a7d534b65ae38bdd7860ee7de9a85e0e8218"
---

# x-95c9d7de — Continue verifier cleanup through bounded output drain

## goal

Keep process ownership active until verifier stdout and stderr reach EOF or a common bounded deadline.

## why

Hosted Core run 48938690653 intermittently returned engine verify output read failed before its process ownership assertions. The verifier currently samples the owned process tree before and after the output drain, leaving an interval without ownership refresh while inherited pipes can still be open.

## non-goals

- Keep the engine digest, version validation, diagnostics, output bytes cap, and owner identity checks intact.

## slices

- global_gate: none

### S1 — Drain both verifier pipes under continued process ownership
- **Status**: done
- **Files**: `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/io/process_guard.rs`
- **Gate**: type
- **Decisions**: Use one bounded post-exit drain for both pipes and continue existing process ownership refresh on Linux while output remains incomplete. Keep existing termination on wait failures and preserve fail-closed behavior for incomplete or oversized output. Preserve existing non-Linux behavior while testing the drain protocol independently of process scheduling.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib verifier_ -- --test-threads=1` passes including complete, incomplete, and over-limit drain coverage."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_engine_trust_spec -- --test-threads=1` passes the existing managed-verifier cases."
  - "`cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` and `bun run validate` pass."
- shipped-in: `ec53a7d534b6`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- review-log: approved by mai-code-2-independent-reviewer — verified at ec53a7d534b6, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 3/3: (1) 3 verifier unit tests passed: complete output cap, already-buffered output after child exit, and incomplete nonblocking read. (2) worker_engine_trust_spec passed 7/7 tests. (3) cargo check --locked --all-targets finished successfully; bun run validate printed validate: PASS. — Independent review verified bounded verifier output draining and process ownership: complete, incomplete and over-limit unit coverage passed; managed-engine trust cases passed; all-target cargo check and validate passed.

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib verifier_ -- --test-threads=1` passes including complete, incomplete, and over-limit drain coverage.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_engine_trust_spec -- --test-threads=1` passes the existing managed-verifier cases.
- `cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T06:14:18.049Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-95c9d7de-all-G7/work"}
