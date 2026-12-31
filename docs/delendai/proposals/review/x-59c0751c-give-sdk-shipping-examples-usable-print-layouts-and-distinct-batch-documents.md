---
id: x-59c0751c
title: "Give SDK shipping examples usable print layouts and distinct batch documents"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.2
createdAt: 2026-12-31T07:21:43.333Z
---

# x-59c0751c — Give SDK shipping examples usable print layouts and distinct batch documents

## goal

Show realistic address, shipment and fulfillment data in SDK render, repeat and split outputs.

## why

The published three-page split example repeats two tiny lines on an otherwise empty A6 sheet.

## non-goals

- Keep the current operations, filenames, SDK APIs and physical paper size.

## slices

- global_gate: none

### S1 — Share self-contained shipping and packing layouts across SDKs
- **Status**: review
- **DependsOn**: [f-e36e2112]
- **Files**: `libs/capabilities/sdk-operation-examples.service.ts`, `libs/capabilities/sdk-operation-examples.service.spec.ts`
- **Gate**: type
- **Decisions**: Use synthetic data and native HTML text with embedded print CSS. Keep all samples offline.
- acceptance:
  - "Run `bun test libs/capabilities/sdk-operation-examples.service.spec.ts` and check that batch and repeat inputs share the right documents."
  - "Run `bun run typecheck` and `bun run validate` and render the samples with the worker."
- shipped-in: `f2a5b4316f5a`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test libs/capabilities/sdk-operation-examples.service.spec.ts` and check that batch and repeat inputs share the right documents.
- Run `bun run typecheck` and `bun run validate` and render the samples with the worker.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":422000,"agent":"gpt-6.3-astra","at":"2026-12-31T07:21:47.344Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-59c0751c-all/parcel-examples","wallMs":422000}
