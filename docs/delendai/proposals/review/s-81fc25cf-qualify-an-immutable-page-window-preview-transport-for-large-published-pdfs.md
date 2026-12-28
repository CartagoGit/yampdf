---
id: s-81fc25cf
title: "Qualify an immutable page-window preview transport for large published PDFs"
kind: spike
status: review
type: proposal
track: preview
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T08:15:38.200Z
---

# s-81fc25cf — Qualify an immutable page-window preview transport for large published PDFs

## goal

Bound actual first-visible-page and deep-page navigation latency for large immutable publications whose global PDF object graph makes normal PDF.js HTTP range loading eager, while preserving the original full publication and its exact export.

## why

Paired rich 150k browser evidence before bounded Pages tree used 295 206 responses totaling 154485925 bytes before open; bounded native tree S1 produced valid depth3/fanout128 with all 150k semantic objects and only 54MiB worker peak. Full qpdf --check hit 2GiB cap and 150k Poppler first-page raster timed out at 240s, showing global reader work remains a separate cost. Wait for v-1ce5b491 S2 actual first-page/deep-jump paired evidence before selecting the design. Native file merge emits a classic bounded xref and known Pages tree; a page-window derived from immutable output may avoid whole-document materialization. A generic full lopdf load is unlikely to improve large-output resource use. Actual matched S2 150k flat→bounded: before document open 295 ranges/154485925B → 58/30044237B (-80.6%), document open 8.558→1.100s, but before first rendered canvas bounded fetches complete 155349069B (297 ranges), first visible headers→canvas 28.096→40.529s with host contention. Pinned PDF.js 6.5.438 worker `_parsedAnnotations` awaits document-wide fieldObjects even for one annotated page; fieldObjects loops all AcroForm.Fields and descendants. Existing viewer correctly sets disableStream/disableAutoFetch and requests only visible page canvases; global annotation parse is the demonstrated next target. Direct source inspection of pinned PDF.js 6.5.438 getOperatorList (pdf.worker.mjs around 59627–59647) shows it awaits _parsedAnnotations before the ANNOTATIONS_DISABLE branch. Merely switching annotationMode to DISABLE therefore cannot avoid the document-wide form traversal on an annotated page and would omit relevant visible appearance.

## non-goals

- No flattening, falsification, mutation or replacement of the full published PDF or its signatures, download/print/export bytes, page count or identity.
- No claiming identical form editing/search for arbitrary derived windows, no skipping PDF validity checks, no unbounded PDF parser, no production deployment.

## slices

- global_gate: none

### S1 — Compare bounded native seek, exact visible-page projection and full-file reader baseline
- **Status**: review
- **Files**: `new:tools/scripts/benchmark/page-window-probe.script.ts`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Instrument the real retained 1k/150k flat/balanced publications and exact worker/engine. Profile actual original byte ranges, xref and global AcroForm fetch, first-canvas and deep page jumps. Evaluate bounded seek/index against native generated classic-xref output only, using existing shared page geometry/resource and annotation semantics; identify a supported subset with exact page box, rotation, resources, content and widget appearance plus cross-page links. Compare actual raster/text/appearance on selected pages, explicit fallback for global-dependent AcroForm calculations/XFA/signatures/encryption or unsupported graph; derived artifact must carry original SHA and page mapping, never be exported as original. No production transport until this proof shows meaningful repeatable first-page/navigation and bounded memory improvement. If not, record evidence and retire this proposal without changing the product. Consider two concrete alternatives from source evidence: (1) native bounded seek/index over classic generated merge output plus exact selected page graph and appearance/field parent chain; lopdf 0.48 parser module is private and Document::load_mem parses full object graph, so prove a safe reusable parser/index route before implementation (small valid synthetic object collections or upstream supported API), never hand-written unsafe PDF parsing. (2) original staged source-file/page index retained under an explicit bounded publication-owned lease, with native exact page mapping, visual/annotation semantics proven and full original export independent; quantify retention disk cost and fallback for complex global dependencies. Avoid vendor patch/skip of PDF.js field validation. If progressive partial canvas is evaluated, label pending annotations clearly and keep busy state until actual complete visual result; never misreport first visible as faithful before annotations. A candidate needs substantial real first-complete-canvas improvement on 150k rich and exact visual hashes including forms and links, bounded RSS and deep page jumps. Browser full-file fallback is valid for unsupported documents. For the retained source strategy, exploit the existing bounded per-source native importer: emit cumulative source page spans only via an explicitly bounded optional receipt or sidecar (over at most 200,000 inputs) while source page counts are already known. Lease already staged immutable files with exact source manifest digest and publication revision; derive only the requested source-local page/window using the existing native PDF graph importer/arrange operations, not a bespoke parser, then map links from source-local to original global page indexes when provable. Measure filesystem inode cost, retained bytes, seek/navigation, lease expiry and explicit unsupported/global-form fallback. Do not copy every page artifact, retain only bounded source inputs or a proven compact index. First-complete-canvas detection still includes annotation fidelity; PDF.js annotationMode=DISABLE is rejected by source evidence above.
- acceptance:
  - "Run `bun tools/scripts/benchmark/page-window-probe.script.ts` on exact 1k and opt-in real 150k retained rich baseline/candidate, independently verify matched page raster/geometry/source identity and original full export hash. Report actual bounded input/read/output bytes, RSS, setup, first-canvas and deep-page timings plus limits and unsupported cases."
  - "Run `bun run typecheck` and `bun run validate`. If measured worthwhile, author scoped native/Preview implementation slices including original publication lifetime, strict immutable digest/range guards, cancellation and full fallback; otherwise document why and close the investigated option."
  - "Run `bun tools/scripts/benchmark/page-window-probe.script.ts` and record explicit proof or rejection of source-local-to-global page mapping, annotation and link targets, form appearance and fallback, retained disk/inode cost, expiry/cancellation and a read-only derived identity that cannot replace the original full export."
- shipped-in: `df3b9617f23f`
- ledger: {"activeMs":5032504,"agent":"gpt-6.2-sol","at":"2026-12-28T01:35:05.504Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/s-81fc25cf-S1/bounded-page-window-probe","wallMs":15359504}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/benchmark/page-window-probe.script.ts` on exact 1k and opt-in real 150k retained rich baseline/candidate, independently verify matched page raster/geometry/source identity and original full export hash. Report actual bounded input/read/output bytes, RSS, setup, first-canvas and deep-page timings plus limits and unsupported cases.
- Run `bun run typecheck` and `bun run validate`. If measured worthwhile, author scoped native/Preview implementation slices including original publication lifetime, strict immutable digest/range guards, cancellation and full fallback; otherwise document why and close the investigated option.
- Run `bun tools/scripts/benchmark/page-window-probe.script.ts` and record explicit proof or rejection of source-local-to-global page mapping, annotation and link targets, form appearance and fallback, retained disk/inode cost, expiry/cancellation and a read-only derived identity that cannot replace the original full export.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T08:15:46.510Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/s-81fc25cf-all/work"}
