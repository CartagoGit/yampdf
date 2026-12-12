---
id: x-1a7f3272
title: "Share bounded inherited PDF page lookups with compose"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T01:07:22.244Z
shipped-in:
  - "44b1a5391d72a3a7c79aa3854f21e00fa5f133cf"
---

# x-1a7f3272 — Share bounded inherited PDF page lookups with compose

## goal

Bound compose traversal and preserve valid inherited geometry, resources and page contents.

## why

Audit N02 and N09 match current develop. Compose performs independent unbounded Parent walks for geometry, rotation and resources; other PDF operations already use a bounded resolver. Its content assembler also accepts direct Contents arrays but rejects an equivalent indirect array. Existing geometry fidelity proposals do not cover these underlying input paths.

## non-goals

- Keep existing compose geometry, resource deduplication and public job data for supported inputs.

## slices

- global_gate: none

### S1 — Reuse checked inheritance and bounded indirect content resolution
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/compose_service.rs`, `product/yampdf/core/tests/compose_import_spec.rs`, `product/yampdf/core/tests/compose_fidelity_spec.rs`
- **Gate**: type
- **Decisions**: Reuse the shared ancestor traversal with a checked outcome and source object identity. Reuse bounded indirect resolution for Contents while preserving operator order and existing optional property defaults.
- acceptance:
  - "`cargo test --release --test compose_import_spec --test compose_fidelity_spec --manifest-path product/yampdf/core/Cargo.toml` preserves valid inherited resources and coordinates, rejects invalid graph states within a bounded traversal, and proves equivalent direct and indirect content arrays."
- ledger: {"activeMs":154503,"agent":"gpt-6.2-sol","at":"2026-12-12T02:25:26.503Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1a7f3272-S1/bounded-compose-inheritance","wallMs":1037503}
- shipped-in: `6294ef7ce615`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 44b1a5391d72, validate exit 0 and tests 16/16 claimed, no recorded run cited; acceptance 1/1: (1) Passed 16 tests: 10 compose fidelity tests and 6 compose import tests; indirect inherited geometry and malformed ancestry, plus direct/indirect /Contents opera… — Verified the delivering merge in the review worktree. The exact Cargo command passed 16/16 tests, and the diff stays within the four claimed source/test files plus the proposal ledger.

## acceptance

- `cargo test --release --test compose_import_spec --test compose_fidelity_spec --manifest-path product/yampdf/core/Cargo.toml` preserves valid inherited resources and coordinates, rejects invalid graph states within a bounded traversal, and proves equivalent direct and indirect content arrays.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T01:07:29.178Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-1a7f3272-all/work"}
