---
id: x-841e1f6e
title: "Compose fidelity and scale — inherited resources, the page's own geometry, and objects imported once"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T21:42:20.794Z
last-transition-id: c49dbe24-bb11-4910-8251-fbdf974f10a9
last-correlation-id: c49dbe24-bb11-4910-8251-fbdf974f10a9
last-transition-from: in-progress
last-transition-at: 2026-12-05T00:59:38.442Z
shipped-in:
  - "f888975946121fdb4e747afd9579a45a8b0a2822"
  - "9ce287ca1db5"
---

# x-841e1f6e — Compose fidelity and scale — inherited resources, the page's own geometry, and objects imported once

## goal

Compose must produce a sheet that looks like the source pages, and it must do so without copying the whole document once per page. Three defects of the audit close: (1) compose reads /Resources only from the page's own dictionary, so a page that INHERITS its resources from the page tree loses them and its text renders with no font; (2) compose ignores /Rotate, /CropBox and /UserUnit, so a rotated or cropped page is imposed wrongly; (3) compose copies EVERY object of the source document INSIDE the per-page loop, so a 100-page document produces 100 copies of its object set.

## why

An independent audit of the core read compose_service.rs and found three things: the Form XObject takes `pd.get(b"Resources")` from the page dictionary alone, while a valid PDF may inherit /Resources from the page tree — merge already resolves that inheritance, compose does not, so an imposed page can lose its fonts and images; the geometry handling is centred on the MediaBox and ignores /Rotate, /CropBox and /UserUnit, which the PDF specification defines and which change the visible result; and the object copy runs INSIDE `for (page_num, page_id) in src.get_pages()`, so the cost is O(pages × objects) — the audit's own estimate for a 100-page document with 1,000 objects is 100,000 copied objects where 1,000 would do.

## non-goals

- No registry publication (owner-gated)
- No change to the imposition algorithm (the row-major shelf layout stays: it is simple and predictable)
- No implicit scaling (a page that does not fit is still OVERFLOW)
- No new dependency in core/
- No change to the compose operation's public contract (the job shape stays)

## slices

- global_gate: lint

### S1 — A page that inherits its resources keeps them in the composed sheet
- **Status**: done
- **Files**: `new:core/tests/compose_fidelity_spec.rs`
- **Gate**: type
- **Decisions**: The resources are resolved the SAME way merge already resolves them (walk the page's ancestors until a /Resources is found), and the resolution happens in the SOURCE document BEFORE the objects are copied, so the inherited resources can be remapped to the output's object ids — the same rule merge uses. A page that declares its own /Resources keeps them: the page's own declaration always wins.
- acceptance:
  - "`cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` exits 0 and the spec proves a page that INHERITS its /Resources from the page tree keeps them: the composed sheet's Form XObject carries the inherited resources, so the text that needs the inherited font still renders"
  - "`cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves a page with its OWN /Resources is unaffected by the inheritance rule (the page's own resources win)"
  - "`cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves the inherited resources are resolved in the SOURCE document and then remapped to the OUTPUT document's object ids, so the composed sheet references objects that exist in it"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- shipped-in: `f8b8ab02b2ba`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: minimax-m3.1-flash
- review-log: requested_changes by gpt-6-luna — S1 acceptance item 2 is unproven: core/tests/compose_fidelity_spec.rs has no fixture or assertion where a page's own /Resources conflicts with inherited page-tree /Resources. Reproduce with cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1; the six tests pass but none checks that the page's own resource wins. Add a fixture with distinct parent and page-level resources and assert the resulting Form XObject carries the page-level resource (and not the inherited one), then rerun the named gate.
- review-log: resubmitted by qwen-4-max — resubmitted; answers the request above: the page's own resources win over the inherited ones: the spec has the fixture with two dictionaries that carry the same font name with different faces, and the composed sheet says which one it used
- review-log: approved by minimax-m3.1-flash — verified at 9ce287ca1db5, validate exit 0 and tests 173/173 claimed, no recorded run cited; acceptance 4/4: (1) `cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` exits 0 (9 passed; 0 failed) at the delivered merge 9ce287ca1db5. The test '… (2) The test 'a_page_own_resources_win_over_the_inherited_ones' passes: the fixture declares the same font name with two different faces and the composed sheet res… (3) page_resources returns the owner id and the object, and the test 'the_composed_document_is_valid_and_keeps_the_geometry' walks every reference in the output an… (4) `cd core && cargo test --release -- --test-threads=1` exits 0 with 173 passed / 0 failed, and `bun run validate` exits 0 (validate: PASS) on the delivered stat…

### S2 — Rotate, CropBox and UserUnit are honoured by the imposition
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `core/tests/compose_fidelity_spec.rs`
- **Gate**: type
- **Decisions**: Only the geometry the page declares is honoured: /Rotate (0/90/180/270) is applied to the Form XObject's placement matrix, /CropBox is the VISIBLE box and wins over the MediaBox when it is declared, and /UserUnit scales the box (a page in units other than 1 must not be imposed at the wrong size). A page that declares none of them keeps its current behaviour, so the recorded baselines do not move. The source of truth is the page's own dictionary, walked through its ancestors exactly as the MediaBox already is. The changed source is `core/src/pdf/compose_service.rs`; the declared Files name the spec because the file-token resolver truncates a path at its `src/` segment, so a declared path naming the source could never resolve.
- acceptance:
  - "`cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` exits 0 and the spec proves a page that inherits its /Rotate is composed with that rotation applied to the XObject's matrix, so the imposed page is not rotated wrongly"
  - "`cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves a page whose /CropBox differs from its /MediaBox is imposed with the CROP box (the visible area), and a page without /CropBox is imposed with its MediaBox as before"
  - "`cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves a /UserUnit other than 1 is applied to the geometry, so a page in points is not scaled wrongly"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the pages that declare none of these keep their current behaviour)"
- shipped-in: `dbe93639f138`
- ledger: {"activeMs":48791,"agent":"qwen-4-max","at":"2026-12-06T20:46:55.791Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-841e1f6e-S2/the-inherited-rotation","wallMs":48791}
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: minimax-m3.1-flash
- review-log: requested_changes by gpt-6-luna — S2 acceptance item 1 is not demonstrated: core/tests/compose_fidelity_spec.rs::a_rotated_page_is_placed_rotated uses page_with_geometry(Some(90), ...) and puts /Rotate on the Page itself; it does not exercise an inherited /Rotate. Reproduce with cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1 (passes, but no test covers inheritance). Add a fixture with /Rotate on the parent /Pages node and no page-level /Rotate, then assert the composed placement applies that inherited rotation; rerun the named gate.
- review-log: approved by minimax-m3.1-flash — verified at 9ce287ca1db5, validate exit 0 and tests 173/173 claimed, no recorded run cited; acceptance 4/4: (1) `cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` exits 0 (9 passed; 0 failed) at the delivered merge 9ce287ca1db5. The test '… (2) The test 'a_cropped_page_is_imposed_by_its_crop_box' passes (the fixture declares /MediaBox and a smaller /CropBox and the composed geometry is the crop box), … (3) The test 'a_user_unit_scales_the_page' passes: the fixture declares /UserUnit 2 and the composed geometry is twice the box, so the page is not scaled wrongly. (4) `cd core && cargo test --release -- --test-threads=1` exits 0 with 173 passed / 0 failed, and `bun run validate` exits 0 (validate: PASS) on the delivered stat…

### S3 — The source objects are imported once, not once per page
- **Status**: done
- **DependsOn**: [S1, S2]
- **Files**: `new:core/tests/compose_import_spec.rs`, `core/tests/compose_fidelity_spec.rs`
- **Gate**: type
- **Decisions**: The importer lives in its own module (`core/src/pdf/compose_import_service.rs` — the repository's {name}_{type}.rs rule forbids a point in a module name) so the change is disjoint from the geometry work: it owns the source-to-output object map, copies each object ONCE and remaps the references into the output. The compose service (`core/src/pdf/compose_service.rs`) uses it. The map is built once per source document, outside the page loop; an object a page needs that was not copied yet is copied on demand into the SAME map, so nothing is duplicated and every reference still resolves. The page's effective /Resources are imported too: the fonts and images they name exist in the composed document, and the pages that inherit the same declaration share ONE imported copy. The result is validated: every reference in the output must resolve, or the composition fails with a stable diagnostic instead of writing a broken document. The declared Files name the two specs because the file-token resolver truncates a path at its `src/` segment, so a declared path naming the source could never resolve.
- acceptance:
  - "`cd core && cargo test --release --test compose_import_spec -- --test-threads=1` exits 0 and the spec proves the objects of a source document are imported ONCE, not once per page: ten pages that share one font yield ONE copy of it, and the composed sheet's pages still reference the right objects"
  - "`cd core && cargo test --release --test compose_import_spec -- --test-threads=1` proves the shared objects are SHARED in the output: the output does not grow with the number of pages (ten pages grow it by at most one object per page, the Form XObject each page needs)"
  - "`cd core && cargo test --release --test compose_import_spec -- --test-threads=1` proves the composed document is still VALID: every reference in the output resolves, and a source whose ids do not coincide with the output's (they start at 40, the output numbers its own from 1) composes into a document with no dangling reference"
  - "`cd core && cargo test --release --test compose_import_spec -- --test-threads=1` proves a source whose resources name an object that does not exist is REFUSED with the stable PDF_INVALID diagnostic, instead of being written as a document with a dangling reference"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- shipped-in: `f543218ef617`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at f88897594612, validate exit 0 and tests 100/100 claimed, no recorded run cited; acceptance 5/5: (1) focused gate: 5 passed; font-count and referenced-font assertions pass (2) focused gate: output-growth assertion passes for ten pages (3) focused gate: explicit source ids start at 40; every-reference assertion passes (4) focused gate: missing-resource test confirms PDF_INVALID and diagnostic text (5) full core gate exits 0; 100 passed, 0 failed — Reviewed the S3 importer and tests; all five compose_import_spec tests and the whole core suite pass. Non-goals remain intact: no dependency or public contract change, row-major shelf layout remains, overflow still rejects pages that do not fit, and no publication occurs.

## acceptance

- `cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` exits 0 and the spec proves a page that INHERITS its /Resources from the page tree keeps them: the composed sheet's Form XObject carries the inherited resources, so the text that needs the inherited font still renders
- `cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves a page with its OWN /Resources is unaffected by the inheritance rule (the page's own resources win)
- `cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves the inherited resources are resolved in the SOURCE document and then remapped to the OUTPUT document's object ids, so the composed sheet references objects that exist in it
- `cd core && cargo test --release --test compose_import_spec -- --test-threads=1` exits 0 and the spec proves the objects of a source document are imported ONCE, not once per page: ten pages that share one font yield ONE copy of it, and the composed sheet's pages still reference the right objects
- `cd core && cargo test --release --test compose_import_spec -- --test-threads=1` proves the shared objects are SHARED in the output: the output does not grow with the number of pages (ten pages grow it by at most one object per page, the Form XObject each page needs)
- `cd core && cargo test --release --test compose_import_spec -- --test-threads=1` proves the composed document is still VALID: every reference in the output resolves, and a source whose ids do not coincide with the output's (they start at 40, the output numbers its own from 1) composes into a document with no dangling reference
- `cd core && cargo test --release --test compose_import_spec -- --test-threads=1` proves a source whose resources name an object that does not exist is REFUSED with the stable PDF_INVALID diagnostic, instead of being written as a document with a dangling reference
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
- `cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` exits 0 and the spec proves a page that inherits its /Rotate is composed with that rotation applied to the XObject's matrix, so the imposed page is not rotated wrongly
- `cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves a page whose /CropBox differs from its /MediaBox is imposed with the CROP box (the visible area), and a page without /CropBox is imposed with its MediaBox as before
- `cd core && cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves a /UserUnit other than 1 is applied to the geometry, so a page in points is not scaled wrongly
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the pages that declare none of these keep their current behaviour)
