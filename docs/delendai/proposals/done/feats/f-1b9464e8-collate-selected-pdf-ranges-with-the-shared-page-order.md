---
id: f-1b9464e8
title: "Collate selected PDF ranges with the shared page order"
kind: feat
status: done
type: proposal
track: core
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T23:22:16.766Z
shipped-in:
  - "349eb15720a4e6329447cb83217f01dfa05b2407"
  - "4ba1d170be6a17e61bed3d65e0be8644e4f0490f"
---

# f-1b9464e8 — Collate selected PDF ranges with the shared page order

## goal

Let callers reconstruct duplex scans by interleaving selected page ranges from multiple PDFs, including reversed back scans and uneven ranges.

## why

The owner's PDFtk reference names shuffle as a separate scan collation workflow at https://www.pdflabs.com/docs/pdftk-man-page/. YamPdf arrangePages already selects, rotates and reverses ranges. Native whole-document interleave and the Preview-bound image evidence projection each implement round robin separately. Use one order for all three and keep the existing selection, fidelity and measurement rules.

## non-goals

- Do not install PDFtk, add a second PDF engine, or reproduce its command language.
- Do not change existing sequential defaults or claim support for forms, signature preservation, OCR or portable browser uploads.

## slices

- global_gate: none

### S1 — Share bounded round robin across PDF order and image evidence
- **Status**: done
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/page_arrangement_spec.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`
- **Gate**: e2e
- **Decisions**: Add optional selectionOrder with sequential and interleaved values matching existing render order terminology. Define one stable linear iteration over active selections (skip depleted inputs without scanning them), shared with whole-document merge and the planner projection. Keep the existing public Rust arrange function as the sequential entry point. Apply the existing selection count bound before materializing parsed selections and reject present non-string parity fields instead of defaulting their value. Keep page tree, reachable content, measurement, rotation and tagged-document policy on the same paths.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test page_arrangement_spec --test worker_contract_spec -- --test-threads=1` proves uneven lengths, reversed backs, repeated pages, parity, rotation and unchanged sequential geometry. Verify rejection of unknown order and malformed selectors."
  - "`bun run test:planner` exercises the shared mapping for real image evidence and unchanged rendered PDF geometry."
  - "`qpdf --check` validates the collated output against independent page geometry and rotation inspection."
- ledger: {"activeMs":97866,"agent":"gpt-6.2-sol","at":"2026-12-11T23:27:29.866Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-1b9464e8-S1/shared-round-robin-pdf-page-order","wallMs":97866}
- shipped-in: `349eb15720a4`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 349eb15720a4, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 3/3: (1) At exact delivered source 349eb15720a4e6329447cb83217f01dfa05b2407, reran the specified locked release command in an isolated worktree with private CARGO_TARGE… (2) At the same exact source, `bun run test:planner` passed (8 Rust planner tests plus four real-worker jobs; qpdf-derived geometry matched recorded dimensions wit… (3) Ran toolbox qpdf 11.3 `--check` on an independently produced six-page interleaved PDF; no syntax/stream errors. Independent page dictionaries confirmed width/o…

### S2 — Expose collation in the supported SDKs and copyable Preview examples
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/tests/contract.php`, `libs/capabilities/sdk-operation-examples.service.ts`, `libs/capabilities/sdk-operation-examples.service.spec.ts`, `apps/preview/tests/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse idiomatic existing arrangePages wrappers and the one Preview SDK example plan. Keep current positional and keyword callers compatible. Exercise the same package and shared worker contract across old and recent compiler versions. Keep this as an example surface until the Preview upload flow is scoped.
- acceptance:
  - "`bun tools/scripts/bindings/test-bindings.script.ts` proves all wrappers agree on ordered output bytes and old callers stay sequential."
  - "`bun test libs/capabilities/sdk-operation-examples.service.spec.ts apps/preview/tests/capabilities.spec.ts --bail` proves the localized copy controls expose executable snippets for the same scan order."
  - "`bun run typecheck` and `bun run validate` pass and the same packed TS declarations compile with the canonical floor and latest versions from the support matrix."
- criterion-evidence: 2 fail libs/capabilities/sdk-operation-examples.service.spec.ts @33f3bfd
- ledger: {"activeMs":621388,"agent":"gpt-6.2-sol","at":"2026-12-11T23:40:33.388Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-1b9464e8-S2/expose-pdf-collation-in-sdks-and-preview","wallMs":621388}
- shipped-in: `9858408c2eba`
- criterion-evidence: 2 fail libs/capabilities/sdk-operation-examples.service.spec.ts @33f3bfd
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 2 fail libs/capabilities/sdk-operation-examples.service.spec.ts @33f3bfd
- criterion-evidence: 2 fail libs/capabilities/sdk-operation-examples.service.spec.ts @33f3bfd
- review-log: approved by gpt-6-luna — verified at 4ba1d170be6a, validate exit 0 and tests 34/34 claimed, no recorded run cited; acceptance 3/3: (1) At exact latest S2 delivery 4ba1d170be6a17e61bed3d65e0be8644e4f0490f, TypeScript contract suite passed 25/25 with 153 expectations, including arrangePages orde… (2) At the same exact delivery, the specified two-file Bun test suite passed 9/9 with 215 expectations, covering all four server SDK examples, interleaved front/ba… (3) At the same exact delivery, `bun run typecheck` and `bun run validate` exited 0. Built ESM/CJS package declarations, packed the TS SDK locally (no publication)…

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test page_arrangement_spec --test worker_contract_spec -- --test-threads=1` proves uneven lengths, reversed backs, repeated pages, parity, rotation and unchanged sequential geometry. Verify rejection of unknown order and malformed selectors.
- `bun run test:planner` exercises the shared mapping for real image evidence and unchanged rendered PDF geometry.
- `qpdf --check` validates the collated output against independent page geometry and rotation inspection.
- `bun tools/scripts/bindings/test-bindings.script.ts` proves all wrappers agree on ordered output bytes and old callers stay sequential.
- `bun test libs/capabilities/sdk-operation-examples.service.spec.ts apps/preview/tests/capabilities.spec.ts --bail` proves the localized copy controls expose executable snippets for the same scan order.
- `bun run typecheck` and `bun run validate` pass and the same packed TS declarations compile with the canonical floor and latest versions from the support matrix.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T23:22:20.914Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-1b9464e8-all/collate-pdf-page-selections"}
