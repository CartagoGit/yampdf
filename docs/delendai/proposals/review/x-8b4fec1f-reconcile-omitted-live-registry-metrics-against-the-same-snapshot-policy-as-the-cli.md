---
id: x-8b4fec1f
title: "Reconcile omitted live registry metrics against the same snapshot policy as the CLI"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T07:42:07.223Z
---

# x-8b4fec1f — Reconcile omitted live registry metrics against the same snapshot policy as the CLI

## goal

Avoid stale counts masquerading as current data when a provider omits a previous day or version.

## why

December 31 audit N03 demonstrated measured rows persisting on Pages when the CLI marks them stale.

## non-goals

- Never infer downloads or rewrite provenance for failed or unsupported providers.

## slices

- global_gate: none

### S1 — Share snapshot reconciliation and cover provider omissions
- **Status**: review
- **DependsOn**: [f-ab507773]
- **Files**: `libs/package-downloads/live-downloads.service.ts`, `libs/package-downloads/tests/live-downloads.spec.ts`
- **Gate**: type
- **Decisions**: Scope updates to successfully queried provider identities. Keep the final snapshot validator and the original source timestamps.
- acceptance:
  - "Run `bun test libs/package-downloads/tests/live-downloads.spec.ts` with omitted source data and offline coverage."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `962bd056af7f`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test libs/package-downloads/tests/live-downloads.spec.ts` with omitted source data and offline coverage.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":249562,"agent":"gpt-6.3-astra","at":"2026-12-31T07:42:11.539Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-8b4fec1f-all/live-metrics","wallMs":249562}
