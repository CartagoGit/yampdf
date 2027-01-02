---
id: x-4e265d3f
title: "Preserve physical sheet extents when Chromium rounds down CSS page sizes"
kind: fix
status: done
type: proposal
track: runtime
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T18:56:49.113Z
shipped-in:
  - "e3aef0050ad3f8628964960c2208fd0f49b0e2aa"
---

# x-4e265d3f — Preserve physical sheet extents when Chromium rounds down CSS page sizes

## goal

Correct subpixel undersizing of static documents with one unambiguous absolute CSS page size while preserving content and strict benchmark admission.

## why

Verified benchmark run https://github.com/CartagoGit/yampdf/actions/runs/52815909500 at c995550ed retained 17 current comparisons. Rejected artifact 18268891626 records Python 0.18.6 render-label pair 1, YamPdf, Chromium 158.0.8127.107, MediaBox 282.95999 by 169.92 pt for 100 by 60 mm (283.46457 by 170.07874 pt), a 0.50458 pt width deficit exceeding the 0.5 pt limit. Local CDP reproduced the dimensions on unmodified CSS. Release 0.63.3 recorded the same issue on core 0.19.4.

## non-goals

- Do not change any oracle, benchmark inputs, pinned packages, publication or deployment. Do not reinterpret mixed, named or conditional page sizes or resize content.

## slices

- global_gate: none

### S1 — Preserve static CSS sheet geometry after printing
- **Status**: done
- **Files**: `product/yampdf/core/src/render/render_service.rs`, `new:product/yampdf/core/src/render/print_geometry_service.rs`, `product/yampdf/core/src/render/mod.rs`, `product/yampdf/core/tests/render_margin_spec.rs`
- **Gate**: type
- **Decisions**: Use the resolved CSS page declaration only when unambiguous. Limit correction to the printer rounding interval and leave all larger deviations visible.
- acceptance:
  - "Run `cargo test --test render_margin_spec -- --test-threads=1` with Chromium and verify physical sheet dimensions alongside margin tests."
  - "Run `bun test tools/scripts/benchmark/tests/runner.spec.ts -t "render fidelity oracle"` to confirm the uncorrected 282.95999 pt width is still rejected."
- shipped-in: `8ba8bfe542d3`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at e3aef0050ad3, validate exit 0 and tests 14/14 claimed, no recorded run cited; acceptance 2/2: (1) 13 Chromium Rust margin and physical sheet geometry cases pass (2) Uncorrected 282.95999 pt width remains rejected by the fidelity oracle — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: frag-tests.log pinned Chrome 13 margin tests and peer11-oracle.log 1 geometry oracle, 14 assertions

## acceptance

- Run `cargo test --test render_margin_spec -- --test-threads=1` with Chromium and verify physical sheet dimensions alongside margin tests.
- Run `bun test tools/scripts/benchmark/tests/runner.spec.ts -t "render fidelity oracle"` to confirm the uncorrected 282.95999 pt width is still rejected.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":906000,"agent":"gpt-6.3-astra","at":"2026-12-30T18:56:54.612Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-4e265d3f-all/label-size","wallMs":4389000}
