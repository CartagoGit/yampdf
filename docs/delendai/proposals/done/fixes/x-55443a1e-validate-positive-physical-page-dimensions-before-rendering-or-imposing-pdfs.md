---
id: x-55443a1e
title: "Validate positive physical page dimensions before rendering or imposing PDFs"
kind: fix
status: done
type: proposal
track: core
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T04:22:11.671Z
shipped-in:
  - "abe6afe272ec3e03d2776411f985aae3ed4682fc"
---

# x-55443a1e — Validate positive physical page dimensions before rendering or imposing PDFs

## goal

Return a stable invalid-input diagnostic for zero and nonrepresentable physical dimensions before renderer startup or PDF construction.

## why

The December 28 audit flagged zero-sized and non-finite unit strings. At f28d08af0, job_contract.rs uses one lexical is_length check for both dimensions and padding, admitting zero width/height and numeric strings that cannot be represented after conversion. length_to_mm and sheet_to_pt do not verify their converted values are finite. The same issue is visible for hand-built calls to the public conversion helpers. Existing callbacks and Go/.NET audit findings have separate landed corrections.

## non-goals

- Changing valid named paper formats, the CSS-owned page mode, unit conversion factors, zero margins and gaps, or imposing a new product page-size limit without platform evidence.

## slices

- global_gate: none

### S1 — Separate positive physical sizes from nonnegative offsets
- **Status**: done
- **Files**: `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/pdf/compose_service.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/job_contract_spec.rs`, `product/yampdf/core/tests/compose_spec.rs`
- **Gate**: type
- **Decisions**: Keep the wire unit syntax, compatible direct conversion helpers and named/CSS modes. Validate the existing six-decimal CSS size projection in the neutral contract before startup. Validate shared sheet and offset conversion to finite PDF points before reading documents. Zero offsets remain valid. Share the existing renderLength rule in the schema and enforce numeric representability at runtime.
- acceptance:
  - "Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test job_contract_spec --test compose_spec`. Cover zero dimensions, long unit strings that overflow parsing or conversion, valid named formats, valid equivalent units, and zero margins and gaps."
  - "Run `bun run validate` and verify the schema admits the same zero offsets while rejecting zero physical dimensions; preserve the CSS-owned render size mode and stable diagnostics in public conversion helpers."
- shipped-in: `abe6afe272ec`
- ledger: {"activeMs":416882,"agent":"gpt-6.2-sol","at":"2026-12-29T04:38:58.882Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-55443a1e-S1/validate-positive-physical-page-dimensions","wallMs":416882}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at abe6afe272ec, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 2/2: (1) Ran the exact focused command: compose_spec 6/6 and job_contract_spec 23/23 passed. Tests cover zero and nonrepresentable sizes, long numeric conversion overfl… (2) bun run validate passed. Reviewed schema definitions separating strictly positive physicalLength for size/sheet from nonnegative renderLength offsets. Confirme… — Independently reviewed exact candidate abe6afe272ec3e03d2776411f985aae3ed4682fc. The focused Rust contract/compose suite passed 29/29 and bun run validate passed. Strict wire conversion rejects zero physical dimensions and point overflow before planner/worker input reads; offsets permit zero. CSS serialization guards both physical axes against rounding to zero, preserves CSS-owned sizing, and direct Rust helpers retain decimal shorthand while wire parsing remains strict.

## acceptance

- Run `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test job_contract_spec --test compose_spec`. Cover zero dimensions, long unit strings that overflow parsing or conversion, valid named formats, valid equivalent units, and zero margins and gaps.
- Run `bun run validate` and verify the schema admits the same zero offsets while rejecting zero physical dimensions; preserve the CSS-owned render size mode and stable diagnostics in public conversion helpers.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T04:22:19.630Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-55443a1e-all/work"}
