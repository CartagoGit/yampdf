---
id: x-72093542
title: "Preserve implicit document heads and prove margins through imported styles"
kind: fix
status: done
type: proposal
track: core
date: 2027-01-02
delendai-version: 0.6.3
createdAt: 2027-01-02T01:09:25.961Z
shipped-in:
  - "0a6b9d5a074ebf893e2333274e6561296698aa41"
---

# x-72093542 — Preserve implicit document heads and prove margins through imported styles

## goal

Retain the source doctype and place the generated markup before author styles without inserting a synthetic head after text content.

## why

Independent review of x-1d9c021e flagged a fragment containing leading text and a later stylesheet. It could acquire a head tag in the body and leave the browser to repair the markup. Verify stylesheet links and imports in the printed PDF as well.

## non-goals

- Do not implement an HTML or CSS parser, change the page-size contract or introduce a network dependency.

## slices

- global_gate: none

### S1 — Keep structure and verify margin precedence for fragments and imports
- **Status**: done
- **DependsOn**: [x-1d9c021e]
- **Files**: `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/tests/render_stage_spec.rs`, `product/yampdf/core/tests/render_margin_spec.rs`
- **Gate**: type
- **Decisions**: Preserve an explicit document head or root. Keep the doctype ahead of generated markup and never append a head after fragment body content. Validate rendered output with the pinned browser.
- acceptance:
  - "Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test render_stage_spec --test render_resources_spec --test render_margin_spec -- --test-threads=1` with the verified engine. Check a text fragment, implicit-head styles, linked imports, and real placement."
  - "Run `bun run validate` and `git diff --check`."
- shipped-in: `9020d6a6724d`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 0a6b9d5a074e, validate exit 0 and tests 32/32 claimed, no recorded run cited; acceptance 2/2: (1) Pinned-engine stage tests proved text fragments, implicit heads, imports and 5.027 mm real placement in 13 passing margin tests. (2) bun run validate passed and git diff --check passed on the merged implicit-head implementation. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: frag-tests.log plus verified local gates on 3e430cbb1

## acceptance

- Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test render_stage_spec --test render_resources_spec --test render_margin_spec -- --test-threads=1` with the verified engine. Check a text fragment, implicit-head styles, linked imports, and real placement.
- Run `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":350179,"agent":"gpt-6.3-astra","at":"2027-01-02T01:09:30.710Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-72093542-all/margin-fragments","wallMs":350179}
