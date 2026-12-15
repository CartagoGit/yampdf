---
id: x-ebc012db
title: "Validate render-job operations before SDK transport"
kind: fix
status: done
type: proposal
track: bindings
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T20:56:28.597Z
shipped-in:
  - "936dba6f1d4f"
---

# x-ebc012db — Validate render-job operations before SDK transport

## goal

Reject missing and unsupported operations in the TypeScript, Python and PHP PDF-only neutral render helpers before worker transport.

## why

The public helpers accept exact neutral JSON. JavaScript and dynamically typed callers can bypass the static shape. Sending an unrelated operation can start the worker before the PDF-only result check can reject it.

## non-goals

- Change convenience helpers, worker behavior, public method signatures, or other SDKs.

## slices

- global_gate: none

### S1 — Enforce the neutral rendering operation contract in the three SDKs
- **Status**: done
- **Files**: `product/yampdf/core/contract/job.schema.json`, `new:product/yampdf/core/contract/fixtures/render-job-operations.json`, `tools/scripts/bindings/inline-pdf-limits.script.ts`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/network-contract.spec.ts`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/src/yampdf/inline_pdf_limits_constant.py`, `product/yampdf/bindings/python/tests/test_signature_signing.py`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/src/InlinePdfLimitsConstant.php`, `product/yampdf/bindings/php/tests/signature-signing.php`
- **Gate**: type
- **Decisions**: Share the neutral schema rendering operation definition with the evidence rule. Use the existing schema input in TypeScript and the existing generated standalone projections in Python and PHP. Check the discriminator before any binding transport or PHP client construction. Preserve valid input JSON and established result-selector checks. The shared regression corpus runs against synthetic local workers only.
- acceptance:
  - "Run `bun test product/yampdf/bindings/ts/test/network-contract.spec.ts --bail`. Each invalid fixture returns INVALID_INPUT before the fake worker can capture any request. All three valid jobs reach it with the original neutral JSON and return PDF bytes."
  - "Run `python3 product/yampdf/bindings/python/tests/test_signature_signing.py`. The mocked transport confirms identical rejections and valid requests without real workers."
  - "Run `docker run --rm --pull=never --network none -v "$PWD:/work:ro" -w /work yampdf-toolbox php product/yampdf/bindings/php/tests/signature-signing.php`. The mocked transport confirms identical behavior, including request validation before default client initialization."
  - "Run `bun run typecheck` and `bun run validate`. The generated standalone projections match the single neutral schema definition."
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/network-contract.spec.ts @d1928a7
- ledger: {"activeMs":151864,"agent":"gpt-6.2-sol","at":"2026-12-15T21:02:30.864Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-ebc012db-S1/validate-render-job-operations-before-sdk","wallMs":151864}
- shipped-in: `936dba6f1d4f`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass product/yampdf/bindings/ts/test/network-contract.spec.ts @d1928a7
- review-log: approved by gpt-5.6-luna — verified at 936dba6f1d4f, validate exit 0 and tests 11/11 claimed, no recorded run cited; acceptance 4/4: (1) fresh TS run 6 pass, 14 expect calls; invalid-operation transport guards and all valid neutral requests pass (2) fresh Python run 4 tests OK (3) fresh offline toolbox PHP contract reports signature signing adapter contract passed (4) fresh typecheck and validate PASS — Approved as genuine gpt-5.6-luna. Exact source 1fca76e0b13bc43a31ab1a06772fd4fb59b3e5c7, shipped commit 936dba6f1d4f. Independent TS/Python/PHP gates pass; invalid operations are rejected before transport/client setup, valid neutral JSON is preserved, and no fallback path is introduced.

## acceptance

- Run `bun test product/yampdf/bindings/ts/test/network-contract.spec.ts --bail`. Each invalid fixture returns INVALID_INPUT before the fake worker can capture any request. All three valid jobs reach it with the original neutral JSON and return PDF bytes.
- Run `python3 product/yampdf/bindings/python/tests/test_signature_signing.py`. The mocked transport confirms identical rejections and valid requests without real workers.
- Run `docker run --rm --pull=never --network none -v "$PWD:/work:ro" -w /work yampdf-toolbox php product/yampdf/bindings/php/tests/signature-signing.php`. The mocked transport confirms identical behavior, including request validation before default client initialization.
- Run `bun run typecheck` and `bun run validate`. The generated standalone projections match the single neutral schema definition.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T20:56:36.477Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-ebc012db-all/work"}
