---
id: x-295fa7ab
title: "Share bounded page property resolution with inspect and image optimization"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T03:03:16.541Z
shipped-in:
  - "d182a3a5a9e3"
---

# x-295fa7ab — Share bounded page property resolution with inspect and image optimization

## goal

Report equivalent geometry for direct and indirect PDF properties and use the bounded ancestor resolver for optimization resource snapshots.

## why

External audit E04 and E05 were independently checked on b1793464. Inspect reads box and scalar properties without dereferencing their values. The local v0.17.0 archive reproduced this through Python's public inspect operation: Poppler reports 360 × 216 pt for equivalent direct and indirect inherited MediaBox values, and YamPdf reports 127 × 76.2 mm for the direct value and 0 × 0 mm for the indirect value. The optimizer has its own unchecked Parent traversal before collecting image budgets. Compose already uses the checked resolver introduced in x-1a7f3272, while x-ee977e75 supplies the whole-output acceptance rule.

## non-goals

- Keep public result and option shapes, successful output preservation and original-PDF optimization fallback.

## slices

- global_gate: none

### S1 — Reuse bounded page ancestry and dereference inspection geometry
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/compose_service.rs`
- **Gate**: type
- **Decisions**: Use the existing checked page ancestor traversal and lopdf value resolution. Share common box property resolution with compose where both operations use the same semantics, preserving their public defaults. Use the checked resolver for optimization resource snapshots and make unreliable snapshots ineligible for replacement so the caller can keep the original output. Preserve ordinary page ordering, inherited values and direct resource snapshots.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib` proves that valid direct and indirect media/crop geometry, rotation and scale report the same dimensions, and that page resource snapshots resolve ordinary bounded inherited resources and retain the established optimization fallback when a snapshot is unavailable."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test compose_import_spec --test compose_fidelity_spec` proves existing composed geometry, resource and output behavior remains compatible."
  - "`bun run validate` passes with the same public contracts."
- shipped-in: `d182a3a5a9e3`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at d182a3a5a9e3, validate exit 0 and tests 71/71 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in this review unit: 65 passed, 0 failed, exit 0 (2.89s run after a cold 5-min release compile) — the lib tests cover the shared bounde… (2) Ran exactly as declared: both suites green, 6 passed, 0 failed, exit 0 — composed font/page sharing and output-size behavior unchanged (3) bun run validate PASS, exit 0 (23 checks ok) in this review unit — Independent reviewer (implementer gpt-6.2-sol). The audit E04/E05 findings hold fixed at the delivered state: inspect dereferences indirect page properties through the checked resolver shared with compose (audit reproduction: indirect inherited MediaBox reported 0x0 before, now the same 127x76.2mm as the direct value), and the optimizer's Parent traversal uses the bounded ancestor walker with unreliable snapshots made ineligible so the original output is preserved. Public result/option shapes unchanged (non-goals hold); validate confirms the neutral contracts. testsPassing/testsTotal = 65 lib + 6 compose, all green in one pass each.

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --lib` proves that valid direct and indirect media/crop geometry, rotation and scale report the same dimensions, and that page resource snapshots resolve ordinary bounded inherited resources and retain the established optimization fallback when a snapshot is unavailable.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test compose_import_spec --test compose_fidelity_spec` proves existing composed geometry, resource and output behavior remains compatible.
- `bun run validate` passes with the same public contracts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T03:03:25.469Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-295fa7ab-all/shared-inspect-optimizer-inheritance"}
