---
id: v-1ce5b491
title: "Bound large merged PDF page tree fanout and measure actual first-page range locality"
kind: perf
status: done
type: proposal
track: core
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T06:23:08.003Z
shipped-in:
  - "cef7378ddad43ccb4c7c88c4625a6b399c4031bb"
  - "d58e1552e279"
---

# v-1ce5b491 — Bound large merged PDF page tree fanout and measure actual first-page range locality

## goal

Reduce large merged-document startup range traffic and first-page latency through a valid, bounded PDF Pages tree while preserving every source page, interactive form, link, output export and resource budget.

## why

Matched real 150,000 distinct-file browser baseline (same worker SHA 45c2ff8d..., corpus d997aca9..., output 154485925 bytes) demanded 295 strict HTTP 206 ranges totaling the complete file before document open; 10.423s document open and 21.496s open-to-canvas. Pinned PDF.js 6.5.438 getPageDict eagerly fetches all top-level Page refs and checkLastPage requests the final page at open. bulk_merge_service currently emits 150,000 direct Pages/Kids references, while large_repeat_service already implements a bounded balanced Pages tree. Real editable form field registry is another global rendering cost; preserve forms and do not claim page tree alone removes it. PDF.js upstream issue https://github.com/mozilla/pdf.js/issues/14570 explains initial last-page Pages-tree behavior; qpdf linearization is a separate structural option, measure before adopting.

## non-goals

- Do not remove, flatten or falsify form appearances, links, page order, document identity or published export.
- Do not change existing native count/byte/object/xref budgets without explicit measured justification, or hide full-file demand from the receipt.
- Do not patch PDF.js to skip required validity checks, force eager full-file download, or make universal claims for arbitrary imported PDFs.

## slices

- global_gate: none

### S1 — Stream a bounded valid Pages tree for file-backed merge using reusable native page-tree construction
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`, `product/yampdf/core/src/pdf/pdf_service/large_repeat_service.rs`, `new:product/yampdf/core/src/pdf/pdf_service/bounded_page_tree_service.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`, `tools/scripts/benchmark/stress_pdf_oracle_helper.py`
- **Gate**: e2e
- **Decisions**: Reuse the existing repeat balanced tree fanout, dictionary construction and parent/count correctness where possible. File merge imports each source once with arbitrary object IDs and unknown initial page count, so allocate needed bounded tree nodes while streaming, with correct page parent IDs before object emission, no full input preparse, bounded per-level bookkeeping, checked IDs/counts and fixed root. Preserve cancellation, output/xref/object limits including additional tree nodes, file atomic publication, canonical images, form field/annotation destinations and source effective page geometry. Existing repeat tree behavior and bytes stay stable where unchanged. Add independent recursive page-tree checks (no cycles, exact counts, parent backlinks/order, kids bound), boundary/object limit failure preserves previous destination. Concrete design from independent read-only review: reuse fanout 128, fixed root ID (1,0), checked depth from configured max_pages by ceil-div, allocate only active path nodes lazily through the same next_id allocator used by imported objects. Map the current source plan.page_ids in order to leaf parent IDs before object emission (emitter order may be arbitrary). Maintain one active node per level with at most fanout child references and checked descendant counts, flush full nodes with known parent, finalize partial nodes bottom-up and fixed root last. Replace global page_ids accumulation with total count and bounded tree bookkeeping. Preflight projected imported unique objects plus exact added tree nodes plus fixed roots against the same min(object,xref) budget and checked IDs; preserve writer byte/offset checks. Test single page, fanout boundaries 128/129/16384/16385, low object budget, and explain small documents may gain unary internal levels at default max capacity; use adaptive height only if it preserves streaming and budget simplicity. Share existing repeat dictionary construction and fanout without changing repeat bytes. The independent pypdf stress oracle must accept legacy flat and balanced page trees, traverse ordered leaves and verify exact parent backlinks/counts/cycles, and report fanout and depth. Its original page/field/link/content/appearance checks remain mandatory.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib bulk_merge_service` and existing large-repeat suite, plus `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec -- --test-threads=1`; cover fanout boundaries, multiple sources/page order, inherited boxes/resources, form and link semantics, strict object/xref/byte limits and cancellation."
  - "Run `bun run validate` and native hosted platform checks. Prove complete PDF semantics with independent qpdf+pypdf oracle on real 1,000 and 150,000 distinct-file corpora, including deep page jumps and visual markers."
  - "Run the existing native stress oracle on the legacy flat baseline and new balanced output, independently validating ordered leaf traversal, each Parent backlink, exact subtree Counts, cycle/duplicate rejection and observed maximum fanout/depth. Retain all original field, link, geometry, marker and appearance checks."
- ledger: {"activeMs":378884,"agent":"gpt-6.2-sol","at":"2026-12-20T06:46:43.884Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-1ce5b491-S1/bound-large-merged-pdf-page-tree-fanout-and","wallMs":1047884}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at cef7378ddad4, validate exit 0 and tests 29/30 claimed, no recorded run cited; acceptance 3/3: (1) independently reran locked offline bulk_merge_service 7/7, large_repeat_service 1/1, worker_contract_spec 21 passed, 1 opt-in ignored, 0 failed; covers fanout/… (2) retained candidate worker SHA 30bcf9925ca8afab607bd0dcec0abc3a6ba8cb990fc8505a84f94c7248641626 at exact source 99113c31; hosted cumulative run 50593926075 succ… (3) retained balanced 1k oracle: 1000 pages, depth3/fanout128, qpdf check and full pypdf+Poppler semantics; flat legacy baseline passes same; negative mutations re… — Independent review against exact product source 99113c31df294c853a7540e8424ebe60881ff3ac and semantic oracle 8ef1bdfaece465688587bc4ef4101c9ca2b513b4, delivered by cef7378ddad43ccb4c7c88c4625a6b399c4031bb. Focused offline Rust suites passed 7/7, 1/1, and 21 pass/1 opt-in ignored. Retained 150k corpus/output receipts, full pypdf graph/page verification, qpdf page count, independent structural negative cases and hosted native platform success were inspected. Full 150k qpdf --check was killed at exit137 and Poppler raster timed out; neither is claimed. Native 1k qpdf/full semantics and flat-vs-balanced raster equality passed. Existing repeat output is byte-stable. No product edits or publication.
- shipped-in: `cef7378ddad4`

### S2 — Quantify reader locality and isolate remaining global form costs
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/preview/tests/merge-performance.spec.ts`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Reuse existing matched benchmark instrumentation and corpus; compare exact raw response bytes before open, number and distribution of ranges, document-open, first visible canvas, deep jumps, sampled browser/server RSS, native file write time and output size. Pin identical environment/inputs and baseline vs candidate builds, independently verify each output; hash change is expected from valid tree restructuring. Disclose real global AcroForm cost and renderer behavior. Retain old approach if no meaningful improvement; if forms still require whole graph, open a separate measured preview-page transport investigation that retains original full exported publication and exact visual fidelity.
- acceptance:
  - "Run `bun test apps/preview/tests/merge-performance.spec.ts --bail` with opt-in real 150k rich corpus and same current baseline 1k/150k; independently verify all pages/order/geometry/forms/links/appearance and selected actual raster. Report honest phase range bytes and RSS, compare measured first-page latency and native cost."
  - "Run `bun run typecheck` and `bun run validate`; no claim that range support guarantees a partial fetch for all PDFs."
- ledger: {"activeMs":236508,"agent":"gpt-6.2-sol","at":"2026-12-20T07:37:19.508Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-1ce5b491-S2/bound-large-merged-pdf-page-tree-fanout-and","wallMs":236508}
- shipped-in: `d58e1552e279`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at d58e1552e279, validate exit 0 and tests 2/3 claimed, no recorded run cited; acceptance 2/2: (1) retained matched 1k/150k flat versus bounded receipts use exact corpus/workload/semantics identity; selected real raster/deep jump and full output independent … (2) typecheck and validate passed; docs distinguish flat/bounded worker identity and changed output bytes, disclose remaining global AcroForm costs, actual range r… — Independent review against exact S2 source d58e1552e279. Correct evidence is v-1ce5b491-S2 flat versus balanced (flat worker 45c2ff8d..., balanced 30bcf992...; output 154,485,925 vs 155,349,069 bytes), not earlier v-c2c635eb receipts. Retained matched 150k identities and pypdf all-page/qpdf count oracle, selected actual raster and deep-jump evidence reviewed; docs accurately disclose global AcroForm cost and lack of proven end-to-end/first-canvas acceleration. Full 150k qpdf --check and Poppler timeout limits remain explicitly noted; no claim those passed. Independently reran current default benchmark (2 pass, 1 opt-in 150k skip, 220 assertions), typecheck, validate. No product edits/publication.

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib bulk_merge_service` and existing large-repeat suite, plus `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec -- --test-threads=1`; cover fanout boundaries, multiple sources/page order, inherited boxes/resources, form and link semantics, strict object/xref/byte limits and cancellation.
- Run `bun run validate` and native hosted platform checks. Prove complete PDF semantics with independent qpdf+pypdf oracle on real 1,000 and 150,000 distinct-file corpora, including deep page jumps and visual markers.
- Run the existing native stress oracle on the legacy flat baseline and new balanced output, independently validating ordered leaf traversal, each Parent backlink, exact subtree Counts, cycle/duplicate rejection and observed maximum fanout/depth. Retain all original field, link, geometry, marker and appearance checks.
- Run `bun test apps/preview/tests/merge-performance.spec.ts --bail` with opt-in real 150k rich corpus and same current baseline 1k/150k; independently verify all pages/order/geometry/forms/links/appearance and selected actual raster. Report honest phase range bytes and RSS, compare measured first-page latency and native cost.
- Run `bun run typecheck` and `bun run validate`; no claim that range support guarantees a partial fetch for all PDFs.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T06:23:13.524Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-1ce5b491-all/work"}
