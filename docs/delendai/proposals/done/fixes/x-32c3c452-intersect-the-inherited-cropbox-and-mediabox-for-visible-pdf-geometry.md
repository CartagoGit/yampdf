---
id: x-32c3c452
title: "Intersect the inherited CropBox and MediaBox for visible PDF geometry"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T07:04:10.751Z
shipped-in:
  - "79968e5d0837659addc6d1ade9820114d84ce52c"
---

# x-32c3c452 — Intersect the inherited CropBox and MediaBox for visible PDF geometry

## goal

Calculate visible PDF dimensions and composed source geometry from the effective intersection of the inherited CropBox and MediaBox.

## why

The supplied one-page fixture is read as 72 x 72 pt by Poppler and 76.2 x 76.2 mm by the current local YamPdf worker through the public TypeScript inspect entrypoint. Inspect and compose both prefer CropBox directly when it is present, losing the MediaBox clip.

## non-goals

- Modify the authored page dictionaries during inspect
- Change the independently documented render output limits or default repeat behavior

## slices

- global_gate: none

### S1 — Share the effective visible PDF rectangle
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/compose_service.rs`, `product/yampdf/core/tests/inspect_geometry_spec.rs`, `product/yampdf/core/tests/compose_fidelity_spec.rs`
- **Gate**: type
- **Decisions**: Reuse existing normalized inherited page-box lookup. Resolve CropBox and MediaBox independently, intersect when both are valid, retain the default MediaBox for an absent CropBox, document malformed or disjoint handling and never expand the visible area beyond a valid MediaBox. Preserve offsets for compose clipping and report physical geometry after rotation and UserUnit. Use repository-generated synthetic PDFs.
- acceptance:
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --release --test inspect_geometry_spec --test compose_fidelity_spec --test large_repeat_spec -- --test-threads=1` proves outward and partial CropBox overlap, inherited/rotated/scaled boxes, shared correct compose placement and regenerated source measurements."
  - "`bun run validate` exits 0."
- ledger: {"activeMs":78876,"agent":"gpt-6.2-sol","at":"2026-12-13T07:37:34.876Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-32c3c452-S1/intersect-the-inherited-cropbox-and-mediabox-for","wallMs":1664876}
- shipped-in: `e73cfcbe5697`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 79968e5d0837, validate exit 0 and tests 33/33 claimed, no recorded run cited; acceptance 2/2: (1) Ran once from G15 root; inspect_geometry 11/11, compose_fidelity 11/11, large_repeat 11 pass 1 opt-in ignored, 0 failed. (2) Ran once; validate: PASS, exit 0. — Approved x-32c3c452 S1 at candidate 79968e5d0837659addc6d1ade9820114d84ce52c. Combined Rust acceptance passed 33 tests with 1 opt-in ignored and validate passed.

## acceptance

- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --release --test inspect_geometry_spec --test compose_fidelity_spec --test large_repeat_spec -- --test-threads=1` proves outward and partial CropBox overlap, inherited/rotated/scaled boxes, shared correct compose placement and regenerated source measurements.
- `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T07:04:20.484Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-32c3c452-all/work"}
