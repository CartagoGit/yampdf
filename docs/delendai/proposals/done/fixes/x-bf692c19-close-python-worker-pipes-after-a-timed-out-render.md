---
id: x-bf692c19
title: "Close Python worker pipes after a timed-out render"
kind: fix
status: done
type: proposal
track: bindings
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T01:34:40.532Z
shipped-in:
  - "34448c50b55f"
---

# x-bf692c19 — Close Python worker pipes after a timed-out render

## goal

Release Linux subprocess pipe descriptors promptly even when a caller retains translated YamPdf timeout exceptions.

## why

Ten 256 KiB renders through the public SDK against a benign idle worker increased open descriptors from 4 to 14 while the ten RENDER_TIMEOUT errors were retained on CPython 3.10.12. Releasing the errors restored 4. A successful post-termination communicate can leave stdin open after a write timeout.

## non-goals

- Change worker provisioning budgets, public timeouts or the worker environment.
- Change process-group ownership or the standard subprocess.run path on other platforms.

## slices

- global_gate: none

### S1 — Close all owned pipes on success and bounded worker failure
- **Status**: done
- **Files**: `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_errors.py`
- **Gate**: type
- **Decisions**: Close the Linux worker's owned pipes in the common cleanup path after the existing bounded group termination and wait. Preserve the original caller-visible exception and chained timeout, avoid an unbounded Popen context-manager wait, and leave the non-Linux subprocess.run path intact. Reuse the existing benign worker fixture builder and test ownership checks.
- acceptance:
  - "Run `python3 product/yampdf/bindings/python/tests/test_errors.py` on Linux. Retain all timeout exceptions from repeated writes to an idle worker; the descriptor count remains at baseline, error code stays RENDER_TIMEOUT, cause stays TimeoutExpired, and the isolated worker group exits while its unrelated control child stays live. Existing successful frame handling still works."
  - "Run `bun run typecheck` and `bun run validate` in the owned unit."
- ledger: {"activeMs":544802,"agent":"gpt-6.2-sol","at":"2026-12-16T01:46:55.802Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-bf692c19-S1/close-python-worker-pipes-after-a-timed-out","wallMs":544802}
- shipped-in: `34448c50b55f`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 34448c50b55f, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 2/2: (1) python3 test_errors.py passed all 10 Linux tests, including retained timeout exceptions, baseline descriptors, RENDER_TIMEOUT/TimeoutExpired cause, isolated gr… (2) bun run typecheck and bun run validate both passed — Genuine Luna review on canonical delivery a8b88e319; exact implementation 34448c50b55f, clean scoped behavior and no unrelated path changes.

## acceptance

- Run `python3 product/yampdf/bindings/python/tests/test_errors.py` on Linux. Retain all timeout exceptions from repeated writes to an idle worker; the descriptor count remains at baseline, error code stays RENDER_TIMEOUT, cause stays TimeoutExpired, and the isolated worker group exits while its unrelated control child stays live. Existing successful frame handling still works.
- Run `bun run typecheck` and `bun run validate` in the owned unit.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T01:34:46.164Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-bf692c19-all/work"}
