---
id: x-c45f2258
title: "The merge keeps the page's GEOMETRY — the inherited /Rotate and /CropBox are materialized per page"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.3.0
createdAt: 2026-12-05T15:36:26.406Z
last-transition-id: 920e3916-9fb9-4419-97b5-4e358a06a7d9
last-correlation-id: 920e3916-9fb9-4419-97b5-4e358a06a7d9
last-transition-from: in-progress
last-transition-at: 2026-12-05T15:44:36.620Z
shipped-in:
  - "127fd3e842f142ba84b09c1fb6f56076f9f58878"
---

# x-c45f2258 — The merge keeps the page's GEOMETRY — the inherited /Rotate and /CropBox are materialized per page

## goal

The merge must not lose a page's geometry: the /Rotate and the /CropBox it inherits from the page tree are materialized on the page itself, exactly like the /MediaBox and the /Resources already are.

## why

An independent audit compared what the merge keeps with what it drops and found that the merge materializes the inherited /MediaBox and /Resources per page but leaves the inherited /Rotate, /CropBox and /UserUnit behind: the source's page tree is not copied, so a page that inherits a rotation from its parent comes out of the merge UNROTATED, and a page that inherits a CropBox comes out with the whole sheet. The merged document is then read by the inspect, which reports the physical size, so the number on the screen is wrong for a merged file. The compose path already resolves all three with its ONE affine transform (proposal x-a616a924); the merge has no transform, so the values must be materialized on the page itself.

## non-goals

- No registry publication (owner-gated)
- No change to the job contract
- No new dependency in core/
- The imposition keeps its own affine transform: this proposal does not touch it
- No change to the shape of the merge's answer

## slices

- global_gate: none

### S1 — The merged page keeps the rotation and the crop box it inherited
- **Status**: done
- **Files**: `new:core/tests/merge_geometry_spec.rs`
- **Gate**: type
- **Decisions**: The merge's page tree is FLAT: the source's /Pages nodes are not copied, so nothing can be inherited from them in the output. Every value a page inherits must therefore be written ON THE PAGE. The merge already does it for the /MediaBox and the /Resources; the /Rotate, the /CropBox and the /UserUnit join them. A page that declares its own values keeps them: only the INHERITED ones are materialized. The merged document is then read by the inspect, which reports the physical size, so the merged page must carry the geometry the source had. SOURCE FILES: `core/src/pdf/pdf_service.rs` (the merge's per-page materialization) and the spec `core/tests/merge_geometry_spec.rs`. The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/pdf/pdf_service.rs` is read as `src/pdf/pdf_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`cd core && cargo test --release --test merge_geometry_spec -- --test-threads=1` exits 0 and the spec proves the merged page keeps the rotation it INHERITED from the source's page tree: the merged document's page declares the /Rotate and the inspect reports the swapped size"
  - "`cd core && cargo test --release --test merge_geometry_spec -- --test-threads=1` exits 0 and the spec proves the merged page keeps the crop box it inherited: the merged document's page declares the /CropBox and the inspect reports the visible area"
  - "`cd core && cargo test --release --test merge_geometry_spec -- --test-threads=1` exits 0 and the spec proves a page that DECLARES its own rotation and crop box keeps them (the merge never overwrites what the page says)"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":12415,"agent":"qwen-4-max","at":"2026-12-05T15:44:36.415Z","generation":1,"models":[{"model":"claude-haiku-4.5","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-c45f2258-S1/merge-geometry","wallMs":12415}
- shipped-in: `2efccb2d75a5`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 127fd3e842f1, validate exit 0 and tests 129/129 claimed, no recorded run cited; acceptance 4/4: (1) Focused gate exited 0; test the_merged_page_keeps_the_rotation_it_inherited passed and asserted /Rotate exists and inspect reports 50×100 mm. (2) Focused gate exited 0; test the_merged_page_keeps_the_crop_box_it_inherited passed and asserted /CropBox exists and inspect reports 60×20 mm. (3) Focused gate exited 0; a_page_that_declares_its_own_geometry_keeps_it passed, asserting /Rotate 180 and the page crop dimensions 80×30 mm. (4) Full core suite exited 0 with 129 passed, 0 failed. — Verified delivery commit 2efccb2d75a5; both named gates passed (focused 4/4, full suite 129/129). Diff is limited to inherited geometry materialization in merge and its spec; proposal non-goals remain untouched.

## acceptance

- `cd core && cargo test --release --test merge_geometry_spec -- --test-threads=1` exits 0 and the spec proves the merged page keeps the rotation it INHERITED from the source's page tree: the merged document's page declares the /Rotate and the inspect reports the swapped size
- `cd core && cargo test --release --test merge_geometry_spec -- --test-threads=1` exits 0 and the spec proves the merged page keeps the crop box it inherited: the merged document's page declares the /CropBox and the inspect reports the visible area
- `cd core && cargo test --release --test merge_geometry_spec -- --test-threads=1` exits 0 and the spec proves a page that DECLARES its own rotation and crop box keeps them (the merge never overwrites what the page says)
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"qwen-4-max","at":"2026-12-05T15:36:29.024Z","generation":1,"models":[{"model":"qwen-4-max","role":"primary"}],"phase":"create","unit":"wip/create/qwen-4-max/x-c45f2258-all-G2/merge-geometry"}
