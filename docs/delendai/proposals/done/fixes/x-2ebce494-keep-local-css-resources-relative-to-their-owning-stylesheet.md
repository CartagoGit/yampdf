---
id: x-2ebce494
title: "Keep local CSS resources relative to their owning stylesheet"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T07:08:57.265Z
shipped-in:
  - "d499e5cc2f69d825260a375998367eb17556ad40"
---

# x-2ebce494 — Keep local CSS resources relative to their owning stylesheet

## goal

Preserve the origin of external CSS files and their local resources throughout PDF rendering.

## why

Confirmed with a real current worker and pinned Chromium. Two stylesheets in different directories each reference their own sample.png. Both output tiles were white. With the identical red and blue images embedded as data URLs, both pixels rendered. The current CSS file branch reads the sheet as text and concatenates it without preserving its origin.

## non-goals

- Implement a CSS engine
- Enable remote network access
- Change local sandbox boundaries or make CSS properties unrelated to resource locations significant
- Map assets from compiled Sass modules in this slice; retain current Sass behavior.

## slices

- global_gate: none

### S1 — Preserve external CSS file origins in the shared rendering pipeline
- **Status**: done
- **Files**: `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/src/styles/styles_service.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/tests/render_resources_spec.rs`, `product/yampdf/core/tests/styles_service_spec.rs`, `product/yampdf/core/tests/render_network_spec.rs`
- **Gate**: e2e
- **Decisions**: Use a shared staging route with one private snapshot per declared CSS file and ordered native stylesheet links. Rebase relative CSS resource references over exact source spans using the CSS Syntax tokenizer and the existing file URL resolver. Keep inline CSS relative to the document base. Native nested imports retain their own origin and the network policy stays independently enforced. Retain the public stylesheet compiler APIs, eager diagnostics, and Sass behavior.
- acceptance:
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --release --test styles_service_spec --test render_resources_spec --test render_network_spec -- --test-threads=1` on a verified managed engine proves different image pixels across two CSS origins, an embedded font, nested imports, document-origin inline CSS, CSS order, missing stylesheet diagnostics and the existing network denial."
  - "`bun run validate` exits 0."
- ledger: {"activeMs":2747653,"agent":"gpt-6.2-sol","at":"2026-12-13T12:00:35.653Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-2ebce494-S1/keep-local-css-resources-relative-to-their","wallMs":15012653}
- shipped-in: `a1cd1fade878`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at d499e5cc2f69, validate exit 0 and tests 21/21 claimed, no recorded run cited; acceptance 2/2: (1) At exact delivery merge d499e5cc2f69d825260a375998367eb17556ad40, `h01-post-019-tests.log` records 21/21 release tests: render_network_spec 6, render_resources… (2) Saved h01-post-019-validate.log and h01-validate-exact.log end with `validate: PASS`; no validation failure recorded for the slice. — Approved for exact delivering merge d499e5cc2f69d825260a375998367eb17556ad40. The focused real-worker suite passes 21/21 tests on the verified managed engine; validate passes. The source-origin fixture verifies distinct PDF pixels for two stylesheet origins, nested imports and embedded font, with explicit network-denial and document-origin checks.

## acceptance

- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --release --test styles_service_spec --test render_resources_spec --test render_network_spec -- --test-threads=1` on a verified managed engine proves different image pixels across two CSS origins, an embedded font, nested imports, document-origin inline CSS, CSS order, missing stylesheet diagnostics and the existing network denial.
- `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T07:09:11.169Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-2ebce494-all/work"}
