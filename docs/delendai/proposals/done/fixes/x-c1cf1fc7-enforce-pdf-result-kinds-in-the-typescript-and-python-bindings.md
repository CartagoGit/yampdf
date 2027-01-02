---
id: x-c1cf1fc7
title: "Enforce PDF result kinds in the TypeScript and Python bindings"
kind: fix
status: done
type: proposal
track: bindings
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T03:17:03.808Z
shipped-in:
  - "9e31ef0d8b75"
---

# x-c1cf1fc7 — Enforce PDF result kinds in the TypeScript and Python bindings

## goal

Return nonempty PDF bytes from every PDF-only SDK operation and preserve the declared JSON outputs of other operations.

## why

A local deterministic worker fixture returned a well-formed JSON inspection frame where both SDKs promise PDF bytes. Path merge, in-memory merge and compose returned the JSON as success. Existing render helpers already reject that mismatch.

## non-goals

- Change or loosen the Rust worker framing protocol, file receipt operations or public entrypoints.
- Add PDF parsing or alter signer authorization and the returned bytes for a successful worker.

## slices

- global_gate: none

### S1 — Apply the established PDF result check to all PDF-only return paths
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/ts/test/errors.spec.ts`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_errors.py`
- **Gate**: type
- **Decisions**: Reuse the existing PDF result guards for merge by path, merge bytes, arrangement, composition, signing and each split element, also rejecting an empty returned PDF. The frame reader continues enforcing its global result count and formatting; declared JSON and file receipts remain unchanged. Preserve exact nonempty bytes and original worker diagnostics. Use deterministic local worker responses for mismatch checks and existing real consumer tests for successful PDF output.
- acceptance:
  - "Run `bun test product/yampdf/bindings/ts/test/errors.spec.ts --bail` for JSON where a single PDF is expected and within a split result, empty PDF, correct PDF bytes and frame count mismatch; preserve successful JSON inspection and the worker diagnostic."
  - "Run `python3 product/yampdf/bindings/python/tests/test_errors.py` for the same public SDK outcome matrix, preserving successful JSON inspection and owned worker cleanup."
  - "Run `bun run typecheck` and `bun run validate`, and replay real pinned-worker SDK merge and compose for valid PDFs."
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/errors.spec.ts @ad858ea
- ledger: {"activeMs":89677,"agent":"gpt-6.2-sol","at":"2026-12-16T03:22:03.677Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c1cf1fc7-S1/enforce-pdf-result-kinds-in-the-typescript-and","wallMs":89677}
- shipped-in: `9e31ef0d8b75`
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/errors.spec.ts @ad858ea
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/errors.spec.ts @ad858ea
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/errors.spec.ts @ad858ea
- review-log: approved by gpt-5.6-luna — verified at 9e31ef0d8b75, validate exit 0 and tests 17/17 claimed, no recorded run cited; acceptance 3/3: (1) TS errors.spec passed 6 relevant tests with 1 platform skip, 52 expectations; PDF-only mismatch/empty/split guards pass while JSON inspection and diagnostics r… (2) Python test_errors.py passed 11/11, including matching PDF/JSON outcome matrix and worker cleanup (3) typecheck and validate passed; retained pinned-worker proof covers valid merge and compose PDF output with receipts intact — Genuine Luna review on canonical delivery 18166b68256415c91cc0a8d84b517f7104867874; scoped TS/Python result-kind guard only.

## acceptance

- Run `bun test product/yampdf/bindings/ts/test/errors.spec.ts --bail` for JSON where a single PDF is expected and within a split result, empty PDF, correct PDF bytes and frame count mismatch; preserve successful JSON inspection and the worker diagnostic.
- Run `python3 product/yampdf/bindings/python/tests/test_errors.py` for the same public SDK outcome matrix, preserving successful JSON inspection and owned worker cleanup.
- Run `bun run typecheck` and `bun run validate`, and replay real pinned-worker SDK merge and compose for valid PDFs.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T03:17:09.172Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-c1cf1fc7-all/work"}
