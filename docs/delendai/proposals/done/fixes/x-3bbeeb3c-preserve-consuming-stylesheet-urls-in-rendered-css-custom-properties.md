---
id: x-3bbeeb3c
title: "Preserve consuming stylesheet URLs in rendered CSS custom properties"
kind: fix
status: done
type: proposal
track: render
date: 2026-12-13
delendai-version: 0.4.22
createdAt: 2026-12-13T18:01:05.216Z
shipped-in:
  - "6ab4d89ad36aa9b2af6e9069b3f36cdffc8e6551"
---

# x-3bbeeb3c — Preserve consuming stylesheet URLs in rendered CSS custom properties

## goal

Match the pinned browser's origin semantics for relative resource values consumed through custom properties across CSS files and inline styles.

## why

A native reproduction with identical synthetic CSS and source assets prints blue from the inline consumer directory when Chromium receives the original styles. YamPdf 0.20.0 prints red from the declaration directory. The eager rewrite changes the resource before Chromium computes the custom property. CSS Custom Properties Level 1 describes the consuming stylesheet's origin for unregistered variables: https://www.w3.org/TR/css-variables-1/#defining-variables.

## non-goals

- Add a CSS evaluator, relax resource admission, widen file access or enable new network requests
- Change normal external stylesheet, imported image and font behavior already verified by x-2ebce494

## slices

- global_gate: none

### S1 — Preserve relative resource semantics through private CSS staging
- **Status**: done
- **Files**: `product/yampdf/core/src/styles/styles_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/tests/render_resources_spec.rs`
- **Gate**: e2e
- **Decisions**: Serve the exact prepared local stylesheet bytes at their original URLs in the owned Chromium target, restricted to configured stylesheet requests and the current page. Preserve renderer network policy, ordering, private ownership and standalone staging compatibility. Let Chromium resolve custom properties, imports and image resources. Discard interception and pending state before target reuse.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test render_resources_spec -- --nocapture` runs without skips with the pinned managed browser and proves distinct rendered image bytes for same-sheet, cross-sheet and inline consumption, including the red-before/blue-oracle fixture and existing ordinary external resources."
  - "`bun run validate` and `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test render_network_spec -- --nocapture` pass; `render_resources_spec` retains snapshot ordering, ordinary local fonts and failure cleanup coverage."
- ledger: {"activeMs":741379,"agent":"gpt-6-luna","at":"2026-12-13T18:16:18.379Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-3bbeeb3c-S1/preserve-css-custom-property-resource-origins","wallMs":741379}
- shipped-in: `374762f9b446`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 6ab4d89ad36a, validate exit 0 and tests 14/14 claimed, no recorded run cited; acceptance 2/2: (1) Exact command ran in isolated review worktree; 8 tests passed, 0 failed, 0 ignored. Final 374762f9 test asserts five pages/cases with exact per-page image byte… (2) bun run validate passed; exact render_network_spec command passed 6/6. render_resources_spec passed 8/8, including ordering/font/resource tests; retained nativ… — Independent review of delivered merge 6ab4d89ad36aa9b2af6e9069b3f36cdffc8e6551. Read delivered implementation and final test-only commit 374762f9. Exact slice gate ran in isolated review worktree: render_resources_spec 8/8 with pinned managed Chromium, render_network_spec 6/6, and bun run validate passed. Retained N01 receipts prove private snapshot lifetime after source deletion, exact per-page five-origin image bytes, and network false/true replay. No scope or compatibility defect found.
- review-attribution: gpt-6-luna from commit 6ab4d89ad36a names refs/heads/wip/implement/gpt-6-luna/x-3bbeeb3c-S1/preserve-css-custom-property-resource-origins (6ab4d89ad36aa9b2af6e9069b3f36cdffc8e6551), opened by gpt-5.6-luna

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test render_resources_spec -- --nocapture` runs without skips with the pinned managed browser and proves distinct rendered image bytes for same-sheet, cross-sheet and inline consumption, including the red-before/blue-oracle fixture and existing ordinary external resources.
- `bun run validate` and `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test render_network_spec -- --nocapture` pass; `render_resources_spec` retains snapshot ordering, ordinary local fonts and failure cleanup coverage.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T18:01:11.919Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-3bbeeb3c-all/work"}
