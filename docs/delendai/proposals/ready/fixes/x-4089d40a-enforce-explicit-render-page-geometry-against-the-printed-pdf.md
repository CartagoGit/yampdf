---
id: x-4089d40a
title: "Enforce explicit render page geometry against the printed PDF"
kind: fix
status: ready
type: proposal
track: render
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T14:11:25.888Z
---

# x-4089d40a — Enforce explicit render page geometry against the printed PDF

## goal

Ensure explicit API page dimensions either match the physical PDF output or produce an actionable error.

## why

A 50 mm by 30 mm explicit CLI job produced A5 when CSS declared an important size, and 70 mm by 90 mm when a named @page won. The planner currently trusts the last ordinary CSS rule without validating the rendered page sizes.

## non-goals

- No PDF scaling, new CSS parser, change to CSS-driven geometry, or behavior change for valid template page margins.

## slices

- global_gate: none

### S1 — Validate effective page size after contract-sized renders
- **Status**: pending
- **Files**: `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/tests/planner_parity_spec.rs`, `docs/planning/03-api-contract.md`
- **Gate**: type
- **Decisions**: Give the generated explicit size declaration important priority, use existing physical PDF page inspection for the final explicit-size guarantee, and reject residual CSS conflicts without resizing a rendered page. Keep measured engine rounding tolerance and leave CSS and unspecified size unchanged.
- acceptance:
  - "Run `cargo test --locked --offline --release --test planner_parity_spec --test render_margin_spec -- --test-threads=1` with the verified browser. Verify important generic CSS is overridden, conflicting later named page errors with its page number, CSS mode preserves mixed sizes, and explicit margins still work."
  - "Run `bun run validate` and verify the actual neutral job CLI against a PDF geometry oracle."

## acceptance

- Run `cargo test --locked --offline --release --test planner_parity_spec --test render_margin_spec -- --test-threads=1` with the verified browser. Verify important generic CSS is overridden, conflicting later named page errors with its page number, CSS mode preserves mixed sizes, and explicit margins still work.
- Run `bun run validate` and verify the actual neutral job CLI against a PDF geometry oracle.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T14:11:34.738Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-4089d40a-all/explicit-render-geometry"}
