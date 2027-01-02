---
id: x-59c0751c
title: "Give SDK shipping examples usable print layouts and distinct batch documents"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.2
createdAt: 2026-12-31T07:21:43.333Z
shipped-in:
  - "f2a5b4316f5a"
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
- **Status**: done
- **DependsOn**: [f-e36e2112]
- **Files**: `libs/capabilities/sdk-operation-examples.service.ts`, `libs/capabilities/sdk-operation-examples.service.spec.ts`
- **Gate**: type
- **Decisions**: Use synthetic data and native HTML text with embedded print CSS. Keep all samples offline.
- acceptance:
  - "Run `bun test libs/capabilities/sdk-operation-examples.service.spec.ts` and check that batch and repeat inputs share the right documents."
  - "Run `bun run typecheck` and `bun run validate` and render the samples with the worker."
- shipped-in: `f2a5b4316f5a`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at f2a5b4316f5a, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 2/2: (1) The targeted spec confirms the batch contains the shipping label and itemized slip for the same order, and repeat reuses the label with count 3. (2) bun run typecheck and bun run validate exited 0; render, repeat and renderBatch each returned PDF bytes from the native worker (25,684, 23,093 and 45,418 bytes… — bun test libs/capabilities/sdk-operation-examples.service.spec.ts: 8 pass, 0 fail. Built native yampdf-worker and rendered all three exact sdkRenderExampleJob inputs with pinned headless engine; each output began %PDF-. Typecheck and validate exited 0.

## acceptance

- Run `bun test libs/capabilities/sdk-operation-examples.service.spec.ts` and check that batch and repeat inputs share the right documents.
- Run `bun run typecheck` and `bun run validate` and render the samples with the worker.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":422000,"agent":"gpt-6.3-astra","at":"2026-12-31T07:21:47.344Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-59c0751c-all/parcel-examples","wallMs":422000}
