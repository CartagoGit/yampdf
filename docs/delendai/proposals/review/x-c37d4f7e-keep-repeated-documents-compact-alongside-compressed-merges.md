---
id: x-c37d4f7e
title: "Keep repeated documents compact alongside compressed merges"
kind: fix
status: review
type: proposal
track: pdf
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T07:04:14.091Z
---

# x-c37d4f7e — Keep repeated documents compact alongside compressed merges

## goal

Use the same bounded serialization policy for buffered repeats and merges while keeping page bodies shared.

## why

Core run 52697992716 measured 51843 bytes for 200 repeated pages against a 143539 byte packed merge, failing the existing fourfold size requirement.

## non-goals

- No rewriting of mixed resource graphs or changes to bulk streaming limits.

## slices

- global_gate: none

### S1 — Share the bounded page writer with buffered repeat
- **Status**: review
- **DependsOn**: [x-8e075ee7]
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/tests/repeat_spec.rs`
- **Gate**: type
- **Decisions**: Keep the existing size threshold. Prune unreachable source objects before packing repeated pages. Leave streaming paths untouched.
- acceptance:
  - "Run `cargo test --test repeat_memory_spec --test repeat_spec` with the pinned renderer, checking the fourfold size threshold and shared content across object streams."
- shipped-in: `1ff5af07076f`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `cargo test --test repeat_memory_spec --test repeat_spec` with the pinned renderer, checking the fourfold size threshold and shared content across object streams.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":165185,"agent":"gpt-6.3-astra","at":"2026-12-30T07:04:20.247Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-c37d4f7e-all/pack-repeat-objects","wallMs":165185}
