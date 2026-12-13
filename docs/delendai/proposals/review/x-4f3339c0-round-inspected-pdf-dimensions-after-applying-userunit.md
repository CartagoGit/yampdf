---
id: x-4f3339c0
title: "Round inspected PDF dimensions after applying UserUnit"
kind: fix
status: review
type: proposal
track: pdf
date: 2026-12-13
delendai-version: 0.4.22
createdAt: 2026-12-13T17:51:51.871Z
---

# x-4f3339c0 — Round inspected PDF dimensions after applying UserUnit

## goal

Report the physical size of the visible page at the existing millimetre precision by rounding only after all transformations.

## why

An exact native worker replay of a rotated 1 by 2 point PDF with UserUnit 1000 reports 706 by 353 mm. Applying the PDF scale to the original coordinates and rounding only the final result gives 705.556 by 352.778 mm. An existing fractional-scale test uses the already rounded unscaled inspect response as its expected value.

## non-goals

- Change inspect's result shape, PDF layout, or the effective box intersection contract
- Change how malformed numeric or rectangle inputs are handled

## slices

- global_gate: none

### S1 — Keep page geometry precise through scaling and rotation
- **Status**: pending
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/tests/inspect_geometry_spec.rs`
- **Gate**: type
- **Decisions**: Convert the original visible box offsets at full precision, apply the existing UserUnit and rotation semantics, and round each reported dimension once. Keep the existing fallback for nonpositive scale. Derive regression expectations from source points and 25.4 mm per 72 points, independently of inspect. Cover a large integer scale with an unequal rotated rectangle and update the circular fractional expectation.
- acceptance:
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test inspect_geometry_spec` fails at the old reported dimensions and passes after the change, including the fractional independent oracle, rotation and clipped box cases."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib` and `bun run validate` preserve inherited and indirect geometry support."
- ledger: {"activeMs":108327,"agent":"gpt-6-luna","at":"2026-12-13T17:55:15.327Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-4f3339c0-S1/round-physical-pdf-dimensions-once","wallMs":108327}
- shipped-in: `30f80308fc78`
- review-state: done
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at landed merge b857eb2dffac0ade618847113661d1d21d6edf49; implementation hash 30f80308fc783d1d9357f4a55f21a2bad866b0bd matches the retained journal. The old native replay reported 706x353 mm versus the precise 705.556x352.778 oracle; corrected inspect tests pass 11/11, serial core lib passes 68/68, and validate passes. A separate non-serial lib run had one unrelated verifier pipe assertion (67/68), disclosed in the evidence; no geometry regression or scope defect found.

## acceptance

- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test inspect_geometry_spec` fails at the old reported dimensions and passes after the change, including the fractional independent oracle, rotation and clipped box cases.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib` and `bun run validate` preserve inherited and indirect geometry support.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T17:52:04.712Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-4f3339c0-all/work"}
