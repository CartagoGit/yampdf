---
id: x-714547ae
title: "Bound PDF page property inheritance traversal"
kind: fix
status: done
type: proposal
track: security
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T07:58:33.223Z
shipped-in:
  - "e0b41a2ab08ba4073a7071ee33c99bb6956390c3"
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
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`
- **Gate**: e2e
- **Decisions**: Use one finite ancestry limit and track visited object IDs to stop repeated nodes. Preserve closest valid ancestor behavior and established fallbacks. Use inline tracking for shallow pages to avoid a new allocation in the common merge path.
- acceptance:
  - "`cargo test --release --locked --lib inherited_` proves ordinary valid inheritance and the finite depth boundary."
  - "`cargo test --release --locked --test inspect_geometry_spec --test merge_geometry_spec --test repeat_spec` proves existing geometry and inherited Resources behavior."
  - "`bun run validate` passes."
- ledger: {"activeMs":89145,"agent":"gpt-6.2-sol","at":"2026-12-11T08:12:10.145Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-714547ae-S1/bound-inherited-pdf-page-lookups","wallMs":89145}
- shipped-in: `c572aece7155`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at e0b41a2ab08b, validate exit 0 and tests 27/27 claimed, no recorded run cited; acceptance 3/3: (1) 5 passed 0 failed (60 filtered out) exit 0 at today's develop head containing the delivered MAX_PAGE_ANCESTOR_DEPTH bound (2) inspect_geometry_spec 8 passed, merge_geometry_spec 5 passed, repeat_spec 9 passed, 0 failed, exit 0 (3) validate PASS exit 0 — All three criteria verified in the review worktree at today's develop head: the bounded page-ancestor walker (MAX_PAGE_ANCESTOR_DEPTH 128, inline tracking for shallow pages) passes its lib tests (5/5) and the geometry/merge/repeat specs (22/22), validate PASS. Acceptance's core/Cargo.toml path ran at its current product/yampdf/core location (repo-wide move)
- review-attribution: gpt-6.2-sol from commit e0b41a2ab08b names refs/heads/wip/implement/gpt-6.2-sol/x-714547ae-S1/bound-inherited-pdf-page-lookups (e0b41a2ab08ba4073a7071ee33c99bb6956390c3), opened by gpt-5.6-luna

## acceptance

- `cargo test --release --locked --lib inherited_` proves ordinary valid inheritance and the finite depth boundary.
- `cargo test --release --locked --test inspect_geometry_spec --test merge_geometry_spec --test repeat_spec` proves existing geometry and inherited Resources behavior.
- `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T07:58:36.573Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-714547ae-all/bound-pdf-page-property-ancestry"}
