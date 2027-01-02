---
id: x-1d9c021e
title: "Honor explicit print margins when author page rules are important"
kind: fix
status: review
type: proposal
track: core
date: 2027-01-02
delendai-version: 0.6.3
createdAt: 2027-01-02T00:56:40.306Z
---

# x-1d9c021e — Honor explicit print margins when author page rules are important

## goal

Apply the requested page margins on the rendered PDF even when an author style sheet declares important page margins.

## why

Audit Y09 reproduced on the pinned engine. A 5 mm request with an important 12 mm author rule places text at 11.906 mm instead of 5.027 mm. A matching MediaBox misses the error.

## non-goals

- Do not parse CSS in Rust, alter author margins when the option is absent, or override document paper size for CSS-sized output.

## slices

- global_gate: none

### S1 — Give explicit margins first stylesheet priority and measure the printed marks
- **Status**: review
- **Files**: `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/tests/render_margin_spec.rs`
- **Gate**: type
- **Decisions**: Use a dedicated leading stylesheet on the pinned engine. Keep base URL placement, page size and charset resolution intact. Test inline, separate, named and layered styles against native PDF placement.
- acceptance:
  - "Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test render_margin_spec -- --test-threads=1` with the pinned engine. Measure the PDF content offsets with and without explicit margins."
  - "Run `bun run validate` and `git diff --check`."
- shipped-in: `5a855adea909`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test render_margin_spec -- --test-threads=1` with the pinned engine. Measure the PDF content offsets with and without explicit margins.
- Run `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":408792,"agent":"gpt-6.3-astra","at":"2027-01-02T00:56:44.149Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-1d9c021e-all/print-margin","wallMs":408792}
