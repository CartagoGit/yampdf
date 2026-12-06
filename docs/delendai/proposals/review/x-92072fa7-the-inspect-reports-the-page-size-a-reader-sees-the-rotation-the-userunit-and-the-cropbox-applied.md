---
id: x-92072fa7
title: "The inspect reports the page size a reader SEES — the rotation, the /UserUnit and the CropBox applied"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.3.0
createdAt: 2026-12-05T13:41:02.822Z
last-transition-id: 4499da9b-700f-4008-a0a7-77004e8ce373
last-correlation-id: 4499da9b-700f-4008-a0a7-77004e8ce373
last-transition-from: in-progress
last-transition-at: 2026-12-05T13:52:49.124Z
---

# x-92072fa7 — The inspect reports the page size a reader SEES — the rotation, the /UserUnit and the CropBox applied

## goal

The inspect must report the PHYSICAL dimensions of a page: the box the reader sees. Today it reports the MediaBox as it is declared, so a page that is rotated 90 degrees, that carries a /UserUnit, or whose visible area is a CropBox smaller than the MediaBox is reported with the wrong size.

## why

An independent audit compared what the core measures with what it shows and found that `inspect` reports the MediaBox as it is declared: `core/src/pdf/pdf_service.rs` walks the page tree for the MediaBox and returns its size, ignoring the page's /Rotate, its /UserUnit and its CropBox. A page that is rotated 90 degrees is therefore reported with its sides the wrong way round, a page that declares /UserUnit 2 is reported at half its physical size, and a page whose visible area is a CropBox is reported with the whole sheet. The bindings and the preview show these numbers to the user, so the number is wrong on the screen.

## non-goals

- No registry publication (owner-gated)
- No change to the job contract
- No new dependency in core/
- The imposition keeps its own geometry: the compose path resolves the rotation and the /UserUnit with the ONE affine transform, and this proposal does not touch it
- No change to the shape of the inspect answer: the same fields, with the physical size in them

## slices

- global_gate: none

### S1 — The inspect reports the PHYSICAL page size
- **Status**: review
- **Files**: `new:core/tests/inspect_geometry_spec.rs`
- **Gate**: type
- **Decisions**: The PHYSICAL box is the box a reader sees: the CropBox when the page declares one (it is the visible area), the MediaBox otherwise; a rotation of 90 or 270 degrees swaps the width and the height; the /UserUnit scales both. The values are INHERITED from the page tree, exactly like the MediaBox is today: a page that declares nothing inherits them. The composition keeps its own geometry (the affine transform resolves the rotation and the /UserUnit there); only the inspect answers with the physical size. The rounding stays the one the inspect uses today (three decimals of a millimetre). SOURCE FILES: `core/src/pdf/pdf_service.rs` (the physical box) and the spec `core/tests/inspect_geometry_spec.rs`. The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/pdf/pdf_service.rs` is read as `src/pdf/pdf_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`cd core && cargo test --release --test inspect_geometry_spec -- --test-threads=1` exits 0 and the spec proves the inspect reports the SWAPPED size of a page rotated 90 degrees (a 100x50 mm page is 50x100 mm on the sheet)"
  - "`cd core && cargo test --release --test inspect_geometry_spec -- --test-threads=1` exits 0 and the spec proves the inspect applies the /UserUnit: a page with /UserUnit 2 is twice as big as its MediaBox"
  - "`cd core && cargo test --release --test inspect_geometry_spec -- --test-threads=1` exits 0 and the spec proves the inspect reports the CropBox when the page declares one (the visible area) and the MediaBox when it does not"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":14945,"agent":"qwen-4-max","at":"2026-12-05T13:52:48.945Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-92072fa7-S1/physical-box","wallMs":14945}
- shipped-in: `5a3f3846abd7`
- review-state: in_review
- review-implementer: qwen-4-max
- review-log: requested_changes by gpt-6-luna — Please normalize inherited /Rotate modulo 360 before deciding whether to swap dimensions. Reproduce using the existing 100x50 mm page fixture with /Rotate 450 (or -90): both are integer multiples of 90 and therefore valid per the PDF Reference, and have the same displayed orientation as 90; this implementation checks only rotate == 90 || rotate == 270 and currently reports 100x50 mm instead of 50x100 mm. Approve when equivalent rotations, including 450 and -90, report 50x100 mm and the focused geometry spec passes.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: the rotation is normalized modulo 360 and the spec proves that a page turned 450 shows what a page turned 90 shows

## acceptance

- `cd core && cargo test --release --test inspect_geometry_spec -- --test-threads=1` exits 0 and the spec proves the inspect reports the SWAPPED size of a page rotated 90 degrees (a 100x50 mm page is 50x100 mm on the sheet)
- `cd core && cargo test --release --test inspect_geometry_spec -- --test-threads=1` exits 0 and the spec proves the inspect applies the /UserUnit: a page with /UserUnit 2 is twice as big as its MediaBox
- `cd core && cargo test --release --test inspect_geometry_spec -- --test-threads=1` exits 0 and the spec proves the inspect reports the CropBox when the page declares one (the visible area) and the MediaBox when it does not
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"qwen-4-max","at":"2026-12-05T13:41:05.167Z","generation":1,"models":[{"model":"qwen-4-max","role":"primary"}],"phase":"create","unit":"wip/create/qwen-4-max/x-92072fa7-all-G2/inspect-physical"}
