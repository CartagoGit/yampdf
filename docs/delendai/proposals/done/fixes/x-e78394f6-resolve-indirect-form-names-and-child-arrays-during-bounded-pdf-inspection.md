---
id: x-e78394f6
title: "Resolve indirect form names and child arrays during bounded PDF inspection"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T14:24:08.269Z
shipped-in:
  - "afb61ab9bb699e694654d0fd4739e9c7af2685d6"
---

# x-e78394f6 — Resolve indirect form names and child arrays during bounded PDF inspection

## goal

Report admissible form names referenced indirectly and mark the form inventory partial when an existing named field cannot be admitted under its current bounds.

## why

A benign synthetic PDF with an indirect T string and indirect Kids array reproduced the audit finding: catalog inspection returned no names for either valid field. The current walker dereferences Fields and the field dictionary but reads T and Kids directly. Text omitted by the existing length policy also leaves formNamesTruncated false.

## non-goals

- Change PDF editing or signature support, extract attachment content, change the wire contract or increase existing traversal/text budgets.

## slices

- global_gate: none

### S1 — Resolve bounded form metadata and keep omission diagnostics truthful
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/tests/inspect_catalog_spec.rs`
- **Gate**: none
- **Decisions**: Use the existing lopdf dictionary dereferencing path for T and Kids. Preserve node, depth and text budgets and the existing partial-result boolean. Omit inadmissible text without treating absent optional names as truncation.
- acceptance:
  - "Run `cargo test --manifest-path product/yampdf/core/Cargo.toml --locked --test inspect_catalog_spec` to prove both indirect names are present, an oversized name is omitted with a partial-result flag, and prior entry, recursion, cycle, default inspection and no-extraction behavior still passes."
  - "Run `bun run validate` and verify the existing catalog schema and worker response fields remain compatible."
- ledger: {"activeMs":127942,"agent":"gpt-6-luna","at":"2026-12-15T14:33:22.942Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-e78394f6-S1/resolve-catalog-form-references","wallMs":127942}
- shipped-in: `afb61ab9bb69`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: minimax-m3.1-flash
- review-log: approved by minimax-m3.1-flash — verified at afb61ab9bb69, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) Passed the exact 7-test inspect_catalog_spec binary in G14 using the shared warm target cache: 7 passed, 0 failed. Coverage included indirect T/Kids resolution… (2) `bun run validate` exited 0; validate PASS. It confirmed repository layout and catalog/worker compatibility checks, including existing neutral-job and worker-r…

## acceptance

- Run `cargo test --manifest-path product/yampdf/core/Cargo.toml --locked --test inspect_catalog_spec` to prove both indirect names are present, an oversized name is omitted with a partial-result flag, and prior entry, recursion, cycle, default inspection and no-extraction behavior still passes.
- Run `bun run validate` and verify the existing catalog schema and worker response fields remain compatible.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T14:24:15.314Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-e78394f6-all-G2/work"}
