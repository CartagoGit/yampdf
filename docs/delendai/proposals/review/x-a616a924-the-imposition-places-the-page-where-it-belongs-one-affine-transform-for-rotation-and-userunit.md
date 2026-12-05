---
id: x-a616a924
title: "The imposition places the page where it belongs — one affine transform for rotation and /UserUnit"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T03:33:43.053Z
last-transition-id: 95b2e112-6d78-49a3-b44e-c89c2b3ca57f
last-correlation-id: 95b2e112-6d78-49a3-b44e-c89c2b3ca57f
last-transition-from: in-progress
last-transition-at: 2026-12-05T03:55:02.200Z
---

# x-a616a924 — The imposition places the page where it belongs — one affine transform for rotation and /UserUnit

## goal

The imposition places every page where it belongs: the rotation is CORRECT and the /UserUnit scales the CONTENT, not only the reserved space.

## why

An independent audit of the compose work read the imposition's geometry and found that the rotation translations do not place the page in the cell the caller reserved, and that the /UserUnit scales the reserved space without scaling the content. Both claims were verified against the code and against the composed output. The 90 degree matrix translates the page to the LEFT of its own cell by the page's height, and the 270 degree matrix places it entirely off the sheet: a page of 200x100 pt reserved at (300,500) lands at (200,500) when rotated 90 degrees and at (400,100) when rotated 270. The four formulas cannot be checked against each other, so a fourth rotation would be a fourth chance to be wrong. The /UserUnit multiplies the box but not the content, so a page in double units is reserved at twice the size and drawn at its original size: the space is right and the content is not, which is the worst kind of defect for a library whose value is physical precision.

## non-goals

- No change to the compose contract, the error codes or the public API
- No implicit scaling: a page that does not fit the sheet is still OVERFLOW
- No change to the pinned engine, the contract schema or the bindings
- No new dependency in core/

## slices

- global_gate: none

### S1 — The imposition places the page where it belongs — one affine transform for rotation and /UserUnit
- **Status**: review
- **Files**: `new:core/tests/compose_affine_spec.rs`
- **Gate**: type
- **Decisions**: The placement is ONE affine transform, not four independent formulas. The source page's box is transformed by the rotation, the four resulting corners are computed, and the rectangle they span is the space the page occupies on the sheet; the translation is then chosen so that rectangle starts exactly at the cell the caller reserved. One rule, no drift: the four rotations are the same rule with a different matrix, and the /UserUnit is a scale INSIDE that transform, so the content is scaled by exactly the same factor as the space it is reserved. The BBox of the Form XObject stays the source page's own box (the transform lives in the placement matrix), so the XObject describes the page it carries. The declared Files name the spec because the file-token resolver truncates a declared path at its `src/` segment, so a declared path naming the source could never resolve.
- acceptance:
  - "`cd core && cargo test --release --test compose_affine_spec -- --test-threads=1` exits 0 and the spec proves the placement is CORRECT for every rotation (0, 90, 180, 270): the four corners of the placed page transform to the rectangle the caller reserved, so no pixel of the page lands outside its own cell"
  - "`cd core && cargo test --release --test compose_affine_spec -- --test-threads=1` proves the /UserUnit scales the CONTENT and not only the reserved space: a page with /UserUnit 2 is twice as big on the sheet AND its content is twice as big, measured by transforming the content's own coordinates"
  - "`cd core && cargo test --release --test compose_affine_spec -- --test-threads=1` proves the geometry is computed by ONE affine transform (the four corners are transformed and the resulting rectangle is taken from them), not by four independent formulas that can drift apart"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the pages that declare no rotation and no /UserUnit keep their current placement)"
- ledger: {"activeMs":85015,"agent":"qwen-4-max","at":"2026-12-05T03:55:02.015Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-a616a924-S1/affine","wallMs":85015}
- shipped-in: `e040b7f1d27d`
- review-state: in_review
- review-implementer: qwen-4-max

## acceptance

- `cd core && cargo test --release --test compose_affine_spec -- --test-threads=1` exits 0 and the spec proves the placement is CORRECT for every rotation (0, 90, 180, 270): the four corners of the placed page transform to the rectangle the caller reserved, so no pixel of the page lands outside its own cell
- `cd core && cargo test --release --test compose_affine_spec -- --test-threads=1` proves the /UserUnit scales the CONTENT and not only the reserved space: a page with /UserUnit 2 is twice as big on the sheet AND its content is twice as big, measured by transforming the content's own coordinates
- `cd core && cargo test --release --test compose_affine_spec -- --test-threads=1` proves the geometry is computed by ONE affine transform (the four corners are transformed and the resulting rectangle is taken from them), not by four independent formulas that can drift apart
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the pages that declare no rotation and no /UserUnit keep their current placement)
