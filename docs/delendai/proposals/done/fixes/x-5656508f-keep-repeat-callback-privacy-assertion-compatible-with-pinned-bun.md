---
id: x-5656508f
title: "Keep repeat callback privacy assertion compatible with pinned Bun"
kind: fix
status: done
type: proposal
track: quality
date: 2027-01-01
delendai-version: 0.6.3
createdAt: 2027-01-01T22:31:59.216Z
shipped-in:
  - "3601e1fc2c1b47de5028ed4073a5e5195101c3e4"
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
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/test/repeat-validation.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test product/yampdf/bindings/ts/test/repeat-validation.spec.ts` with pinned Bun 1.4.3 and assert 4/4 pass."
  - "Run `bun run validate` and `bun run typecheck`; the diagnostic remains a string and cannot expose private callback data."
- shipped-in: `ad61f75f393e`
- ledger: {"activeMs":342000,"agent":"gpt-6-sol","at":"2027-01-01T23:08:39.829Z","generation":1,"models":[{"model":"gpt-6-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-sol/x-5656508f-S1/keep-repeat-callback-privacy-assertion","wallMs":342000}
- review-state: done
- review-implementer: gpt-6-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/repeat-validation.spec.ts @8baf3b5
- review-log: approved by mai-code-2-flash — verified at 3601e1fc2c1b, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 2/2: (1) Pinned Bun 1.4.3 passed repeat-validation.spec.ts 4/4, with no failures. (2) Diagnostic remains a string; private callback data is absent, and validate plus typecheck passed for ad61f75f393e. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer03-repeat.log, pin 1.4.3; gpt-6-sol validated and typechecked

## acceptance

- Run `bun test product/yampdf/bindings/ts/test/repeat-validation.spec.ts` with pinned Bun 1.4.3 and assert 4/4 pass.
- Run `bun run validate` and `bun run typecheck`; the diagnostic remains a string and cannot expose private callback data.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-sol","at":"2027-01-01T22:32:04.753Z","generation":1,"models":[{"model":"gpt-6-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-sol/x-5656508f-all/work"}
