---
id: x-714547ae
title: "Bound PDF page property inheritance traversal"
kind: fix
status: review
type: proposal
track: security
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T07:58:33.223Z
---

# x-714547ae — Bound PDF page property inheritance traversal

## goal

PDF inspection, repeat and merge share finite checked page-ancestor traversal and preserve ordinary inherited geometry and resources.

## why

Static inspection found repeated ancestor loops without a hop bound or repeated-ID check. Existing tests already verify ordinary inheritance semantics; the shared limit should preserve those results and keep processing finite.

## non-goals

- Keep the current rendering and PDF operation interfaces. Use valid acyclic nested-property fixtures for focused regression tests.

## slices

- global_gate: none

### S1 — Reuse a bounded page-ancestor walker across PDF operations
- **Status**: pending
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`
- **Gate**: e2e
- **Decisions**: Use one finite ancestry limit and track visited object IDs to stop repeated nodes. Preserve closest valid ancestor behavior and established fallbacks. Use inline tracking for shallow pages to avoid a new allocation in the common merge path.
- acceptance:
  - "`cargo test --release --locked --lib inherited_` proves ordinary valid inheritance and the finite depth boundary."
  - "`cargo test --release --locked --test inspect_geometry_spec --test merge_geometry_spec --test repeat_spec` proves existing geometry and inherited Resources behavior."
  - "`bun run validate` passes."
- ledger: {"activeMs":89145,"agent":"gpt-6.2-sol","at":"2026-12-11T08:12:10.145Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-714547ae-S1/bound-inherited-pdf-page-lookups","wallMs":89145}
- shipped-in: `c572aece7155`

## acceptance

- `cargo test --release --locked --lib inherited_` proves ordinary valid inheritance and the finite depth boundary.
- `cargo test --release --locked --test inspect_geometry_spec --test merge_geometry_spec --test repeat_spec` proves existing geometry and inherited Resources behavior.
- `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T07:58:36.573Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-714547ae-all/bound-pdf-page-property-ancestry"}
