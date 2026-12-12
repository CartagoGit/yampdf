---
id: x-81a3b034
title: "Preserve the exact inherited MediaBox when repeating PDF pages"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T01:15:35.360Z
shipped-in:
  - "c4aaffcbf1cfc3ab21984055016fb1839150067d"
---

# x-81a3b034 — Preserve the exact inherited MediaBox when repeating PDF pages

## goal

Preserve all four coordinates of each source MediaBox through repeat output.

## why

Audit N08 remains on current develop. The repeat path omits inherited MediaBox from materialization and can reconstruct it from reported millimeters using a zero origin. The existing merge import already preserves the original inherited object.

## non-goals

- Keep output geometry results and original content commands independent of display rounding.

## slices

- global_gate: none

### S1 — Reuse existing exact inherited page property materialization
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/tests/repeat_spec.rs`
- **Gate**: type
- **Decisions**: Take MediaBox directly from the selected page or its verified ancestor and remap references as other inherited page properties are remapped.
- acceptance:
  - "`cargo test --release --test repeat_spec --manifest-path product/yampdf/core/Cargo.toml` proves exact nonzero inherited coordinates survive repeating a valid PDF page."
- ledger: {"activeMs":98113,"agent":"gpt-6.2-sol","at":"2026-12-12T01:44:10.113Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-81a3b034-S1/repeat-media-box-origin","wallMs":98113}
- shipped-in: `76d297d1d735`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at c4aaffcbf1cf, validate exit 0 and tests 9/9 claimed, no recorded run cited; acceptance 1/1: (1) exact delivering merge c4aaffcbf1cfc3ab21984055016fb1839150067d was tested with `cargo test --locked --offline --release --test repeat_spec --manifest-path pro… — Independent review passed at exact delivered merge c4aaffcbf1cfc3ab21984055016fb1839150067d. Scoped offline release-mode repeat_spec suite passed 9/9; evidence: .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/catalog/x-81a3b034.md and x-81a3b034-repeat_spec.log. No unrelated checks or code changes.

## acceptance

- `cargo test --release --test repeat_spec --manifest-path product/yampdf/core/Cargo.toml` proves exact nonzero inherited coordinates survive repeating a valid PDF page.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T01:15:42.145Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-81a3b034-all/work"}
