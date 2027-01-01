---
id: x-5656508f
title: "Keep repeat callback privacy assertion compatible with pinned Bun"
kind: fix
status: in-progress
type: proposal
track: quality
date: 2027-01-01
delendai-version: 0.6.3
createdAt: 2027-01-01T22:31:59.216Z
---

# x-5656508f — Keep repeat callback privacy assertion compatible with pinned Bun

## goal

Restore bindings-tier1 certification on pinned Bun 1.4.3 while retaining the repeat callback diagnostic privacy assertion.

## why

The pinned Bun 1.4.3 matcher rejects the negative string toContain assertion although the callback diagnostic is a string; hosted bindings-tier1 failed at repeat-validation.spec.ts:56.

## non-goals

- No public API or worker behavior change
- No CI version change

## slices

- global_gate: none

### S1 — Use a portable explicit string privacy assertion
- **Status**: pending
- **Files**: `product/yampdf/bindings/ts/test/repeat-validation.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test product/yampdf/bindings/ts/test/repeat-validation.spec.ts` with pinned Bun 1.4.3 and assert 4/4 pass."
  - "Run `bun run validate` and `bun run typecheck`; the diagnostic remains a string and cannot expose private callback data."
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/repeat-validation.spec.ts @3f06374

## acceptance

- Run `bun test product/yampdf/bindings/ts/test/repeat-validation.spec.ts` with pinned Bun 1.4.3 and assert 4/4 pass.
- Run `bun run validate` and `bun run typecheck`; the diagnostic remains a string and cannot expose private callback data.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-sol","at":"2027-01-01T22:32:04.753Z","generation":1,"models":[{"model":"gpt-6-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-sol/x-5656508f-all/work"}
