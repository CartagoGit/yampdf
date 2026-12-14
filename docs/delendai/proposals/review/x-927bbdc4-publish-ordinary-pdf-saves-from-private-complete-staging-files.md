---
id: x-927bbdc4
title: "Publish ordinary PDF saves from private complete staging files"
kind: fix
status: review
type: proposal
track: core
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T19:38:12.039Z
---

# x-927bbdc4 — Publish ordinary PDF saves from private complete staging files

## goal

Guarantee that the public save operation publishes a complete file at once, with private staging and one native publish path across consumers.

## why

The audit identifies the ordinary save fallback that writes directly into a visible destination even though signing and file-backed output already have a strict publish helper. The staging folder also inherits broadly readable Unix defaults.

## non-goals

- Changing public save signatures or the worker protocol.
- Changing the ACL of user-selected destination directories or adding a platform filesystem dependency.

## slices

- global_gate: none

### S1 — Reuse strict native publication and private staging for ordinary saves
- **Status**: review
- **Files**: `product/yampdf/core/src/io/save_service.rs`, `product/yampdf/core/src/pdf/pdf_signer.rs`, `docs/planning/03-api-contract.md`
- **Gate**: type
- **Decisions**: Route ordinary and signed bytes through the existing strict staged publish primitive. Use the existing native private directory and file helpers. Preserve overwrite and existing-target semantics. Return the existing save IO error if the destination cannot publish a complete file exclusively. Record intentional Unix private mode and leave destination ACL ownership to callers.
- acceptance:
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib save_service -- --test-threads=1` verifies private staging, failed write cleanup and exact whole-file publication."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test save_spec --test worker_save_spec -- --test-threads=1` verifies existing-target refusal, explicit overwrite, absolute resolved paths and installed worker routing."
  - "`bun run validate` passes and the public contract describes the same complete-file publication semantics for installed SDKs."
- shipped-in: `90b1e4eb4b52`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib save_service -- --test-threads=1` verifies private staging, failed write cleanup and exact whole-file publication.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test save_spec --test worker_save_spec -- --test-threads=1` verifies existing-target refusal, explicit overwrite, absolute resolved paths and installed worker routing.
- `bun run validate` passes and the public contract describes the same complete-file publication semantics for installed SDKs.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":626000,"agent":"gpt-6-luna","at":"2026-12-14T19:38:16.836Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-927bbdc4-all-G2/private-atomic-pdf-save","wallMs":626000}
