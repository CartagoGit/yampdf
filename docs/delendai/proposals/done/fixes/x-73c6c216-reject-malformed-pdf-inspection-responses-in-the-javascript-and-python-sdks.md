---
id: x-73c6c216
title: "Reject malformed PDF inspection responses in the JavaScript and Python SDKs"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T21:13:50.837Z
shipped-in:
  - "7221ac640b6a49a357b3d3628f7990d567745599"
---

# x-73c6c216 — Reject malformed PDF inspection responses in the JavaScript and Python SDKs

## goal

Return stable diagnostics before exposing corrupt inspection responses to a JavaScript or Python consumer.

## why

The worker contract audit reproduced null and array root replies, non-object catalogs and incomplete catalog records using harmless synthetic frames. A valid older worker without a catalog feature remains supported.

## non-goals

- Change the native inspect transport or catalog format.
- Change other bindings without separately verifying their existing result contracts.

## slices

- global_gate: none

### S1 — Validate base inspection and the optional catalog before returning either
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/python/tests/test_contract.py`
- **Gate**: type
- **Decisions**: The Python wheel prerequisite f-f88abb01 S1 is done on develop at 47b47f49a36262fd29dad67e4e572c5198545d04. Validate the base result and optional extension against the native inspect writer. Allow empty collections, unresolved bookmark targets, bounded truncation and the absent optional catalog on earlier workers. Reject malformed worker results with IO_ERROR. Use UNSUPPORTED_CAPABILITY only for explicit catalog requests whose otherwise valid result lacks that extension. Reuse typed results and mock-worker fixture builders.
- acceptance:
  - "Run `bun test product/yampdf/bindings/ts/test/contract.test.ts --bail` and `python3 -m unittest discover -s product/yampdf/bindings/python/tests -p test_contract.py` with the managed fixtures. Synthetic responses cover null and array roots, empty or non-object catalog, wrong nested field types, valid catalog including empty arrays, and a valid older worker without a catalog."
  - "Run `bun run typecheck` and `bun run validate`. Preserve ordinary inspection and explicit opt-in behavior with the installed worker, including metadata and page boxes."
- ledger: {"activeMs":315758,"agent":"gpt-6.2-sol","at":"2026-12-15T22:06:03.758Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-73c6c216-S1/reject-malformed-pdf-inspection-responses-in-the","wallMs":315758}
- shipped-in: `b92fbb6ef159`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 7221ac640b6a, validate exit 0 and tests 62/62 claimed, no recorded run cited; acceptance 2/2: (1) Retained exact evidence log digests match the manifest: synthetic-pass covers null/array roots, malformed catalogs, wrong nested fields, valid empty arrays/unr… (2) Official delendai validate passed from the owned review worktree with exit 0; source review confirms native page dimensions and pages permit zero, native v0.29… — Approved by actual MAI Code 2 Flash (mai-code-2-flash) after independent source review. Direct Bun/Python retries were permission-denied; no permissions were broadened, and the verdict relies on retained manifest-anchored evidence plus the freshly executed official delendai validate.

## acceptance

- Run `bun test product/yampdf/bindings/ts/test/contract.test.ts --bail` and `python3 -m unittest discover -s product/yampdf/bindings/python/tests -p test_contract.py` with the managed fixtures. Synthetic responses cover null and array roots, empty or non-object catalog, wrong nested field types, valid catalog including empty arrays, and a valid older worker without a catalog.
- Run `bun run typecheck` and `bun run validate`. Preserve ordinary inspection and explicit opt-in behavior with the installed worker, including metadata and page boxes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T21:13:57.948Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-73c6c216-all/work"}
