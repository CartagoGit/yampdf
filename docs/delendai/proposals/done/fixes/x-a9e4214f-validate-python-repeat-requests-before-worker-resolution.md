---
id: x-a9e4214f
title: "Validate Python repeat requests before worker resolution"
kind: fix
status: done
type: proposal
track: bindings
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T03:36:43.105Z
shipped-in:
  - "4ade82c8c38a"
---

# x-a9e4214f — Validate Python repeat requests before worker resolution

## goal

Reject malformed count and callback repeat inputs with the stable INVALID_INPUT code before provisioning or spawning a worker.

## why

On develop, Python forwards zero, boolean, string and fractional counts to the worker. A non-callable template is reported as CANCELLED and a non-mapping template result raises a raw TypeError. The normalized Python adapter can classify these errors consistently before transport.

## non-goals

- Change supported runtime versions, the neutral schema, the file-backed repeat contract or the Rust output page budget.
- Introduce a second definition of the default inline page limit.

## slices

- global_gate: none

### S1 — Validate both public Python repeat modes at the adapter boundary
- **Status**: done
- **Files**: `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/src/yampdf/inline_pdf_limits_constant.py`, `product/yampdf/bindings/python/tests/test_errors.py`, `tools/scripts/bindings/inline-pdf-limits.script.ts`
- **Gate**: type
- **Decisions**: Generate the existing neutral defaultRepeatCount maximum for the standalone Python SDK using the current limits generator. Apply it only to the bytes-returning count helper, exclude booleans and non-integers, and preserve the existing outputPath/large-output guidance. Validate the mutually exclusive modes, callable template, iterable data excluding scalar text or mappings, and each callback result as a render mapping. Keep supported ordered iterables, document order and successful result bytes. Report CANCELLED only for execution failure of a valid callback, preserving its cause. The core retains final render validation and the real total page budget.
- acceptance:
  - "Run `python3 product/yampdf/bindings/python/tests/test_errors.py` to cover invalid and valid count and callback inputs, exact configured limit and one beyond, no transport for invalid helper shape, stable exception codes and cause, and exact ordered valid worker submissions."
  - "Run `bun tools/scripts/bindings/inline-pdf-limits.script.ts` twice, `bun run typecheck` and `bun run validate`; the generated Python limit follows the schema and other SDK files have no change."
- ledger: {"activeMs":79130,"agent":"gpt-6.2-sol","at":"2026-12-16T03:41:25.130Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-a9e4214f-S1/validate-python-repeat-requests-before-worker","wallMs":79130}
- shipped-in: `4ade82c8c38a`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 4ade82c8c38a, validate exit 0 and tests 14/14 claimed, no recorded run cited; acceptance 2/2: (1) Python test_errors.py passed 14/14, covering count/callback validation, exact limit and overflow, no transport, stable codes/causes, and ordered valid submissi… (2) inline-pdf-limits generator ran twice; typecheck and validate passed with generated Python limit/schema parity — Genuine Luna review on exact source c4db02d4e5d773a6e5addbf45a5c1af5016844f1; callback __str__ hardening is outside declared acceptance.

## acceptance

- Run `python3 product/yampdf/bindings/python/tests/test_errors.py` to cover invalid and valid count and callback inputs, exact configured limit and one beyond, no transport for invalid helper shape, stable exception codes and cause, and exact ordered valid worker submissions.
- Run `bun tools/scripts/bindings/inline-pdf-limits.script.ts` twice, `bun run typecheck` and `bun run validate`; the generated Python limit follows the schema and other SDK files have no change.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T03:36:48.566Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-a9e4214f-all/work"}
