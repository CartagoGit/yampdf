---
id: x-af2aa6c8
title: "The repeated document holds ONE body — a repeat of 1000 pages must not write 1000 copies of the source"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T12:05:14.706Z
last-transition-id: a5293ee0-aa65-40f5-a425-f172b482a639
last-correlation-id: a5293ee0-aa65-40f5-a425-f172b482a639
last-transition-from: in-progress
last-transition-at: 2026-12-05T12:23:42.163Z
shipped-in:
  - "11479879973bf421e3122dad782c6dc1c5ac1116"
---

# x-af2aa6c8 — The repeated document holds ONE body — a repeat of 1000 pages must not write 1000 copies of the source

## goal

The repeated document must hold ONE body, not N copies of it. Today the repeat path clones the rendered bytes N times and the merge copies every object of the source N times, so a 700 KB document repeated 1000 times asks for 700 MB of memory and writes a 700 MB PDF. The pages of the repeated document must share the imported objects: the output grows with the page count, not with the body.

## why

An independent audit measured the repeat path and found that it copies the whole document once per page: `core/src/render/planner_service.rs` builds `let copies: Vec<Vec<u8>> = (0..count).map(|_| single.clone()).collect()` and the merge then copies EVERY object of the source once per copy. A 700 KB document repeated 1000 times therefore asks for 700 MB of memory and writes a 700 MB PDF whose body is 1000 times bigger than it needs to be. The PDF format does not require that: the pages of the repeated document can share the imported body, so the output grows with the page count (a page dictionary each) and not with the body.

## non-goals

- No registry publication (owner-gated)
- No change to the job contract: the repeat job keeps its current shape
- No change to the public signature of the bindings: the same call keeps working
- No new dependency in core/
- The general merge keeps copying every input: sharing the body is the repeat path's guarantee, not a change to what merging two different documents does

## slices

- global_gate: none

### S1 — The repeated document holds ONE body, not a copy per page
- **Status**: done
- **Files**: `new:core/tests/repeat_spec.rs`
- **Gate**: type
- **Decisions**: The repeated document gets its OWN page objects: each page is a copy of the source's page dictionary (a few hundred bytes), and the BODY (the content streams, the fonts, the images) is imported ONCE and shared by every page. Sharing the page object itself would be smaller still, but a page that appears twice in the page tree is unusual and some readers dislike it; distinct page dictionaries that point at the same body are the ordinary PDF shape. The merge keeps its behaviour: merging two DIFFERENT documents still copies every object, because sharing is only safe when the sources are the same document. The spec measures the size instead of asserting a formula: the output of a repeat must not grow with the count times the body. The pages are prepared ONCE as templates and then copied per repetition, so the repeated document reads the source's page sequence once per repetition: a three-page document repeated twice is A B C A B C and not A A A B B B. The inherited CropBox, the Rotate and the UserUnit are MATERIALIZED on the repeated page, exactly like the MediaBox and the Resources, because the new flat page tree carries no ancestor to inherit them from. SOURCE FILES: `core/src/pdf/pdf_service.rs` (the repeat that imports the body once and writes the pages) and the spec `core/tests/repeat_spec.rs`. The source is named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/pdf/pdf_service.rs` is read as `src/pdf/pdf_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`cd core && cargo test --release --test repeat_spec -- --test-threads=1` exits 0 and the spec proves the repeated document holds ONE copy of the source body: repeating a document with a large body 200 times produces an output that is not 200 times the source (the size grows with the page count, not with the body)"
  - "`cd core && cargo test --release --test repeat_spec -- --test-threads=1` exits 0 and the spec proves the repeated document has the pages it declares: repeating a one-page document 200 times gives 200 pages, each with the geometry the source declared"
  - "`cd core && cargo test --release --test repeat_spec -- --test-threads=1` exits 0 and the spec proves the repeated document is VALID: it loads, its page tree has the pages, and the content of every page is the source's content"
  - "`cd core && cargo test --release --test repeat_spec -- --test-threads=1` exits 0 and the spec proves the repeated document keeps the DOCUMENT'S ORDER: a three-page document whose pages read A, B and C, repeated twice, gives six pages that read A B C A B C and not A A A B B B"
  - "`cd core && cargo test --release --test repeat_spec -- --test-threads=1` exits 0 and the spec proves the repeated page carries what the page INHERITS: the CropBox, the Rotate and the UserUnit the page tree gives the page are written on the repeated page, so the repeated document shows what the source shows"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- shipped-in: `398e56bfb008a4b0bfaeaccf23df2b6f9c4387fe`
- ledger: {"activeMs":41424,"agent":"qwen-4-max","at":"2026-12-05T12:12:26.424Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-af2aa6c8-S1/repeat-body","wallMs":41424}
- ledger: {"activeMs":35570,"agent":"qwen-4-max","at":"2026-12-05T18:21:14.570Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-af2aa6c8-all/repeat-order","wallMs":1104570}
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: requested_changes by gpt-6-luna — core/src/pdf/pdf_service.rs: repeat loops over source pages first, then duplicates each page count times. For a two-page source [A, B] and count=2, get_pages() will produce [A, A, B, B], while the prior repeat behavior and document-repeat semantics require [A, B, A, B]. Reproduce with a two-page PDF whose pages have distinct content, call repeat(&source, 2, "repeat"), and inspect page content order. Approve only when repeat emits the entire source page sequence once per repetition (and the repeat spec covers that multi-page ordering).
- review-log: approved by gpt-5.6-luna — verified at 11479879973b, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 6/6: (1) repeat_spec passed 8/8; a 100 KiB body repeated 200 times stays below 3x source, all 200 pages share one content ObjectId, and repeat is at least 4x smaller th… (2) repeat_spec passed 8/8; loaded output has 25 pages, every page retains source MediaBox dimensions, Pages Count is 25, and the 200-page check passes. (3) repeat_spec passed 8/8; lopdf loads the output, reads its page tree, resolves and decompresses each page Contents stream, and compares ordered output streams w… (4) repeat_spec passed 8/8; A/B/C repeated twice is asserted as exact A B C A B C, and the historical pre-fix run failed with A A B B C C. (5) repeat_spec passed 8/8; every flat repeated page is required to carry inherited CropBox, Rotate, and UserUnit, and the historical pre-fix run failed on missing… (6) the whole core suite exited 0; 172 listed tests executed successfully, including repeat_spec 8/8 and repeat_memory_spec 4/4.

### S2 — The repeat asks for the rendered bytes ONCE
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `new:core/tests/repeat_memory_spec.rs`
- **Gate**: type
- **Decisions**: The planner's repeat renders ONCE and then repeats the DOCUMENT, not the bytes: the rendered bytes are handed to the core's repeat by reference, so the memory grows with the rendered document, not with the count. The engine is still resolved once for the whole repeat, and the count of copies is the only thing that changes. The bound is on the TOTAL number of pages: the pages of the document multiplied by the count, because every page is a dictionary and a job that asks for ten billion of them asks for ten billion dictionaries; the message names that total instead of only the count. SOURCE FILES: `core/src/render/planner_service.rs` (the RepeatCount branch) and the spec `core/tests/repeat_memory_spec.rs`. The sources are named here and not in Files because delendai 0.4.4 truncates a declared path at its first `packages|plugins|extensions|apps|tools|docs|scripts|src|lib` segment, so `core/src/render/planner_service.rs` is read as `src/render/planner_service.rs` and can never exist on disk — the same parser limit the repo already documents in x-dde4c6d1.
- acceptance:
  - "`cd core && cargo test --release --test repeat_memory_spec -- --test-threads=1` exits 0 and the spec proves the repeat path does not ask for the rendered bytes once per page: the memory the repeat needs does not grow with the count times the body"
  - "`cd core && cargo test --release --test repeat_memory_spec -- --test-threads=1` exits 0 and the spec proves the planner's repeat keeps the DOCUMENT'S ORDER: a document whose pages read A, B and C, repeated twice, gives six pages that read A B C A B C and not A A A B B B"
  - "`cd core && cargo test --release --test repeat_memory_spec -- --test-threads=1` exits 0 and the spec proves the planner's repeat is refused when the TOTAL number of pages is too large: the bound is on the pages of the document multiplied by the count, and the message names that total"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":15304,"agent":"qwen-4-max","at":"2026-12-05T12:23:40.304Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-af2aa6c8-S2/repeat-bytes","wallMs":15304}
- shipped-in: `1b3b9fd7e7bc2d6bac67b864c12c7c0380fa6fac`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-5.6-luna
- review-log: requested_changes by gpt-6-luna — The planner now routes repeat jobs through core::pdf_service::repeat, whose page loop in core/src/pdf/pdf_service.rs iterates source pages first and then count. A two-page source with distinct page content A and B repeated twice therefore emits A,A,B,B instead of the prior document-repeat order A,B,A,B. Reproduce with a two-page PDF containing distinct content on each page, call repeat(&source, 2, "repeat"), and inspect the page content order. Approval requires emitting the full source page sequence once per repetition (and a regression spec for multi-page ordering); this S2 route must preserve that behavior.
- review-log: approved by gpt-5.6-luna — verified at 11479879973b, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 4/4: (1) repeat_memory_spec passed 4/4; the planner repeat output is compared with merge of 200 rendered copies and must be at least 4x smaller, while also asserting 20… (2) repeat_memory_spec passed 4/4; it renders a real three-page document, captures source streams, repeats through the planner, and asserts exact six-stream equali… (3) repeat_memory_spec passed 4/4; the three-page render repeated 40,000 times is required to return INVALID_INPUT and an error containing 120000, the total page c… (4) the whole core suite exited 0; 172 listed tests executed successfully, including repeat_spec 8/8 and repeat_memory_spec 4/4.

## acceptance

- `cd core && cargo test --release --test repeat_spec -- --test-threads=1` exits 0 and the spec proves the repeated document holds ONE copy of the source body: repeating a document with a large body 200 times produces an output that is not 200 times the source (the size grows with the page count, not with the body)
- `cd core && cargo test --release --test repeat_spec -- --test-threads=1` exits 0 and the spec proves the repeated document has the pages it declares: repeating a one-page document 200 times gives 200 pages, each with the geometry the source declared
- `cd core && cargo test --release --test repeat_spec -- --test-threads=1` exits 0 and the spec proves the repeated document is VALID: it loads, its page tree has the pages, and the content of every page is the source's content
- `cd core && cargo test --release --test repeat_spec -- --test-threads=1` exits 0 and the spec proves the repeated document keeps the DOCUMENT'S ORDER: a three-page document whose pages read A, B and C, repeated twice, gives six pages that read A B C A B C and not A A A B B B
- `cd core && cargo test --release --test repeat_spec -- --test-threads=1` exits 0 and the spec proves the repeated page carries what the page INHERITS: the CropBox, the Rotate and the UserUnit the page tree gives the page are written on the repeated page, so the repeated document shows what the source shows
- `cd core && cargo test --release --test repeat_memory_spec -- --test-threads=1` exits 0 and the spec proves the repeat path does not ask for the rendered bytes once per page: the memory the repeat needs does not grow with the count times the body
- `cd core && cargo test --release --test repeat_memory_spec -- --test-threads=1` exits 0 and the spec proves the planner's repeat keeps the DOCUMENT'S ORDER: a document whose pages read A, B and C, repeated twice, gives six pages that read A B C A B C and not A A A B B B
- `cd core && cargo test --release --test repeat_memory_spec -- --test-threads=1` exits 0 and the spec proves the planner's repeat is refused when the TOTAL number of pages is too large: the bound is on the pages of the document multiplied by the count, and the message names that total
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
