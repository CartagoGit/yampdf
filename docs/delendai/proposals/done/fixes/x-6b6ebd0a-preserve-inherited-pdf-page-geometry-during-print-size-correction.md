---
id: x-6b6ebd0a
title: "Preserve inherited PDF page geometry during print size correction"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T09:09:55.422Z
shipped-in:
  - "d3080d8f0bdf"
---

# x-6b6ebd0a — Preserve inherited PDF page geometry during print size correction

## goal

Keep the original print when an ancestor constrains the displayed crop or orientation.

## why

December 31 audit N06. Inspecting only leaf dictionaries misses inherited CropBox and Rotate.

## non-goals

- No change to the print-size tolerance or PDF rendering API.

## slices

- global_gate: none

### S1 — Guard sheet correction with the bounded page tree walker
- **Status**: done
- **DependsOn**: [x-4e265d3f]
- **Files**: `product/yampdf/core/src/render/print_geometry_service.rs`, `product/yampdf/core/src/pdf/pdf_service.rs`
- **Gate**: type
- **Decisions**: Reuse the checked PDF parent walker and decline optional rewriting if a parent is malformed or carries page constraints.
- acceptance:
  - "Run `cargo test --locked --lib print_geometry_service` from Core with inherited crop and rotation, a malformed parent and a positive control for the same unguarded page."
  - "Run `bun run validate` and `git diff --check`."
- shipped-in: `d3080d8f0bdf`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at d3080d8f0bdf, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) cargo print_geometry_service passed 1/1 with inherited crop/rotation, malformed parent and positive control coverage (2) bun run validate and git diff --check passed — Independent geometry evidence complete.

## acceptance

- Run `cargo test --locked --lib print_geometry_service` from Core with inherited crop and rotation, a malformed parent and a positive control for the same unguarded page.
- Run `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":84894,"agent":"gpt-6.3-astra","at":"2026-12-31T09:09:59.725Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-6b6ebd0a-all/inherited-geometry","wallMs":84894}
