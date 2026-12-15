---
id: x-5d1a4ee8
title: "Keep the neutral SDK render helpers byte-returning"
kind: fix
status: done
type: proposal
track: bindings
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T14:16:25.273Z
shipped-in:
  - "ef8208bece09"
---

# x-5d1a4ee8 — Keep the neutral SDK render helpers byte-returning

## goal

Guarantee that the TypeScript, Python and PHP PDF-only neutral render helpers validate worker-only receipt and image-evidence requests before transport and return bytes for supported jobs.

## why

The audit and an independent inspection found that the worker can return a JSON file receipt or a PDF and evidence pair for valid neutral jobs. All three convenience helpers promise a single byte result, but can pass those worker-only options through. A type mismatch must be detected before a file-backed worker operation can publish a file.

## non-goals

- Remove worker operations, change its private result framing or change Preview's direct worker path.
- Add or freeze new public typed file receipt and evidence APIs in this slice.

## slices

- global_gate: none

### S1 — Validate PDF-only SDK calls against the existing neutral response contract
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/tests/contract.php`
- **Gate**: none
- **Decisions**: Treat request fields already documented in the neutral schema as worker-only when they select a JSON receipt or multiple frames. Reuse the existing binding error taxonomy and worker transport. Validate before invoking the worker while preserving supported neutral fields, output types, validation diagnostics, and direct-worker capabilities.
- acceptance:
  - "Run `bun run test:worker` to prove the TS, Python and PHP SDK helpers accept byte-returning render, batch and repeat; reject enabled image evidence and file-backed output before worker launch; leave the requested destination absent; and reject an unexpected non-byte frame with a binding diagnostic."
  - "Run `bun run validate` and the existing direct-worker image and file-repeat tests to verify the private worker still emits its genuine evidence pair and atomic file receipt under the existing opt-ins."
- ledger: {"activeMs":143074,"agent":"gpt-6-luna","at":"2026-12-15T14:40:45.074Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-5d1a4ee8-S1/preserve-pdf-render-result-contract","wallMs":143074}
- shipped-in: `ef8208bece09`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at ef8208bece09, validate exit 0 and tests 105/105 claimed, no recorded run cited; acceptance 2/2: (1) bun run test:worker exited 0 with native parity PASS: TS 71 pass, Python 33 tests OK, PHP all checks; 11 corruption fixtures x 3 bindings were clean, byte-only… (2) bun run validate exited 0; retained native-image 4/4 and native-repeat 1/1 receipts confirm direct worker evidence pair and atomic file receipt under opt-in pa… — Independent gpt-5.6-luna review in G43. Exact shipped-in source ef8208bece09 reviewed; six binding implementation/test files only. Fresh worker parity passed and validate passed. PDF-only helpers preserve byte-returning contract while direct worker capabilities remain intact. Approval is scoped to x-5d1a4ee8 S1; no release certification claim.

## acceptance

- Run `bun run test:worker` to prove the TS, Python and PHP SDK helpers accept byte-returning render, batch and repeat; reject enabled image evidence and file-backed output before worker launch; leave the requested destination absent; and reject an unexpected non-byte frame with a binding diagnostic.
- Run `bun run validate` and the existing direct-worker image and file-repeat tests to verify the private worker still emits its genuine evidence pair and atomic file receipt under the existing opt-ins.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T14:16:35.198Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-5d1a4ee8-all-G2/work"}
