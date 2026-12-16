---
id: x-f5e0d44b
title: "Align the neutral JSON transport schema with batch and count-repeat validation"
kind: fix
status: review
type: proposal
track: core
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T01:09:49.166Z
---

# x-f5e0d44b — Align the neutral JSON transport schema with batch and count-repeat validation

## goal

Keep the JSON Schema accepted transport requests in agreement with Rust for renderBatch and identical-source count repeats.

## why

The exact alpha worker rejected four synthetic jobs accepted by Draft 7: an empty batch, a child with no source, a repeat with count and data, and a count repeat without a source. The transport schema currently describes host callback options in the same repeat object while Rust keeps callbacks host-side.

## non-goals

- Remove host-language repeat callbacks or narrow independently supported PDF operations.
- Change the worker output protocol or schema version solely to correct invalid shapes.

## slices

- global_gate: none

### S1 — Share transport source constraints and retain SDK callback semantics
- **Status**: review
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/tests/job_contract_spec.rs`
- **Gate**: none
- **Decisions**: Reference one render source schema from render, batch documents and count repeat. Keep the existing repeat count limit definition and file-backed output options. Host bindings continue to send resolved documents as renderBatch; the worker continues to be the runtime authority for file and aggregate limits.
- acceptance:
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test job_contract_spec` covers the source and mode constraints and the native rejection categories. Independently validate the published schema with Draft 7 against the worker for the four audited shapes and representative accepted inline, file, batch and repeat inputs."
  - "`bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts product/yampdf/bindings/ts/test/repeat-validation.spec.ts` verifies the host callback path."
  - "`bun run validate` passes with the existing schema projections."
- criterion-evidence: 2 pass product/yampdf/bindings/ts/test/async-repeat.spec.ts @32684e7
- ledger: {"activeMs":225207,"agent":"gpt-6.2-sol","at":"2026-12-16T01:17:08.207Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-f5e0d44b-S1/align-the-neutral-json-transport-schema-with","wallMs":225207}
- shipped-in: `2ac388d0f945`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 2 pass product/yampdf/bindings/ts/test/async-repeat.spec.ts @32684e7

## acceptance

- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test job_contract_spec` covers the source and mode constraints and the native rejection categories. Independently validate the published schema with Draft 7 against the worker for the four audited shapes and representative accepted inline, file, batch and repeat inputs.
- `bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts product/yampdf/bindings/ts/test/repeat-validation.spec.ts` verifies the host callback path.
- `bun run validate` passes with the existing schema projections.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T01:09:55.445Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-f5e0d44b-all/work"}
