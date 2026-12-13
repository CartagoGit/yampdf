---
id: x-2ebce494
title: "Keep local CSS resources relative to their owning stylesheet"
kind: fix
status: ready
type: proposal
track: product
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T07:08:57.265Z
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
- **Status**: pending
- **Files**: `product/yampdf/core/src/styles/styles_service.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/tests/render_resources_spec.rs`, `product/yampdf/core/tests/styles_service_spec.rs`, `product/yampdf/core/tests/render_network_spec.rs`
- **Gate**: e2e
- **Decisions**: Share ordered stylesheet preparation across the planner and staged HTML paths. Preserve existing preload and missing-file diagnostics, CSS cascade, nested imports and CSS data or fragment URLs. Prove linked external fonts and deterministic staging before choosing between native stylesheet links and parsing URL tokens. Keep inline CSS relative to the document base and the network-disabled policy enforced independently. Track Sass module-relative assets as a separately scoped follow-up.
- acceptance:
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --release --test styles_service_spec --test render_resources_spec --test render_network_spec -- --test-threads=1` on a verified managed engine proves different image pixels across two CSS origins, an embedded font, nested imports, document-origin inline CSS, CSS order, missing stylesheet diagnostics and the existing network denial."
  - "`bun run validate` exits 0."

## acceptance

- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --release --test styles_service_spec --test render_resources_spec --test render_network_spec -- --test-threads=1` on a verified managed engine proves different image pixels across two CSS origins, an embedded font, nested imports, document-origin inline CSS, CSS order, missing stylesheet diagnostics and the existing network denial.
- `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T07:09:11.169Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-2ebce494-all/work"}
