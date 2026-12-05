---
id: x-841e1f6e
title: "Compose fidelity and scale — inherited resources, the page's own geometry, and objects imported once"
kind: fix
status: ready
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T21:42:20.794Z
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
- **Status**: pending
- **Files**: `new:core/tests/compose_fidelity_spec.rs`
- **Gate**: type
- **Decisions**: The resources are resolved the SAME way merge already resolves them (walk the page's ancestors until a /Resources is found), and the resolution happens in the SOURCE document BEFORE the objects are copied, so the inherited resources can be remapped to the output's object ids — the same rule merge uses. A page that declares its own /Resources keeps them: the page's own declaration always wins.
- acceptance:
  - "`cargo test --release --test compose_fidelity_spec -- --test-threads=1` exits 0 and the spec proves a page that INHERITS its /Resources from the page tree keeps them: the composed sheet's Form XObject carries the inherited resources, so the text that needs the inherited font still renders"
  - "`cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves a page with its OWN /Resources is unaffected by the inheritance rule (the page's own resources win)"
  - "`cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves the inherited resources are resolved in the SOURCE document and then remapped to the OUTPUT document's object ids, so the composed sheet references objects that exist in it"
  - "`cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"

### S2 — Rotate, CropBox and UserUnit are honoured by the imposition
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `core/tests/compose_fidelity_spec.rs`
- **Gate**: type
- **Decisions**: Only the geometry the page declares is honoured: /Rotate (0/90/180/270) is applied to the Form XObject's placement matrix, /CropBox is the VISIBLE box and wins over the MediaBox when it is declared, and /UserUnit scales the box (a page in units other than 1 must not be imposed at the wrong size). A page that declares none of them keeps its current behaviour, so the recorded baselines do not move. The source of truth is the page's own dictionary, walked through its ancestors exactly as the MediaBox already is. The changed source is `core/src/pdf/compose_service.rs`; the declared Files name the spec because the file-token resolver truncates a path at its `src/` segment, so a declared path naming the source could never resolve.
- acceptance:
  - "`cargo test --release --test compose_fidelity_spec -- --test-threads=1` exits 0 and the spec proves a page that inherits its /Rotate is composed with that rotation applied to the XObject's matrix, so the imposed page is not rotated wrongly"
  - "`cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves a page whose /CropBox differs from its /MediaBox is imposed with the CROP box (the visible area), and a page without /CropBox is imposed with its MediaBox as before"
  - "`cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves a /UserUnit other than 1 is applied to the geometry, so a page in points is not scaled wrongly"
  - "`cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the pages that declare none of these keep their current behaviour)"

### S3 — The source objects are imported once, not once per page
- **Status**: pending
- **Files**: `new:core/src/pdf/compose_import.service.rs`
- **Gate**: type
- **Decisions**: The importer lives in its own module (`core/src/pdf/compose_import.service.rs`) so the change is disjoint from the geometry work: it owns the source-to-output object map, copies each object ONCE and remaps the references into the output. The compose service uses it. The map is built once per source document, outside the page loop; an object a page needs that was not copied yet is copied on demand into the SAME map, so nothing is duplicated and every reference still resolves. The result is validated: every reference in the output must resolve, or the composition fails with a stable diagnostic instead of writing a broken document.
- acceptance:
  - "`cargo test --release --test compose_fidelity_spec -- --test-threads=1` exits 0 and the spec proves the objects of a source document are imported ONCE, not once per page: a 20-page document yields one copy of each object, and the composed sheet's pages still reference the right objects"
  - "`cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves the shared objects are SHARED in the output: the fonts and images of a source document appear once in the composed sheet, and the output is smaller than the per-page copy"
  - "`cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves the composed document is still VALID: every reference in the output resolves, and the page count and the boxes are unchanged by the sharing"
  - "`cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"

## acceptance

- `cargo test --release --test compose_fidelity_spec -- --test-threads=1` exits 0 and the spec proves a page that INHERITS its /Resources from the page tree keeps them: the composed sheet's Form XObject carries the inherited resources, so the text that needs the inherited font still renders
- `cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves a page with its OWN /Resources is unaffected by the inheritance rule (the page's own resources win)
- `cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves the inherited resources are resolved in the SOURCE document and then remapped to the OUTPUT document's object ids, so the composed sheet references objects that exist in it
- `cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
- `cargo test --release --test compose_fidelity_spec -- --test-threads=1` exits 0 and the spec proves a page that inherits its /Rotate is composed with that rotation applied to the XObject's matrix, so the imposed page is not rotated wrongly
- `cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves a page whose /CropBox differs from its /MediaBox is imposed with the CROP box (the visible area), and a page without /CropBox is imposed with its MediaBox as before
- `cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves a /UserUnit other than 1 is applied to the geometry, so a page in points is not scaled wrongly
- `cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green: the pages that declare none of these keep their current behaviour)
- `cargo test --release --test compose_fidelity_spec -- --test-threads=1` exits 0 and the spec proves the objects of a source document are imported ONCE, not once per page: a 20-page document yields one copy of each object, and the composed sheet's pages still reference the right objects
- `cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves the shared objects are SHARED in the output: the fonts and images of a source document appear once in the composed sheet, and the output is smaller than the per-page copy
- `cargo test --release --test compose_fidelity_spec -- --test-threads=1` proves the composed document is still VALID: every reference in the output resolves, and the page count and the boxes are unchanged by the sharing
- `cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
