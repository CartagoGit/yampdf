---
id: x-138db9c4
title: "Explain Python worker and provisioning time budgets"
kind: fix
status: review
type: proposal
track: bindings
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T03:39:22.817Z
---

# x-138db9c4 — Explain Python worker and provisioning time budgets

## goal

Describe what the Python timeout bounds and how to get a predictable cold-start path.

## why

The installed SDK resolves or downloads the verified worker before it invokes the worker subprocess with the requested timeout. The README explains both cold and cached installs but gives no indication that provisioning time is separate.

## non-goals

- Redefine timeout, add a new public parameter, or alter worker/registry provisioning.

## slices

- global_gate: none

### S1 — Describe the distinct timing budgets beside Python worker setup
- **Status**: review
- **Files**: `product/yampdf/bindings/python/README.md`
- **Gate**: type
- **Decisions**: Document that timeout is in seconds and applies while communicating with the worker, including native PDF operations or browser rendering under it. Asset resolution and validation precede the worker deadline. Point to existing offline or explicitly installed worker guidance for first-operation latency. Keep the current implementation as the source for any exact internal provisioning budget.
- acceptance:
  - "Run `python3 product/yampdf/bindings/python/tests/test_errors.py` and review the README statement against the order of _worker_cmd and _execute_worker, default timeout signatures, and separately bounded asset download in worker_assets.py."
  - "Run `bun run validate` and confirm only the Python README changed."
- ledger: {"activeMs":657406,"agent":"gpt-6.2-sol","at":"2026-12-16T03:52:07.406Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-138db9c4-S1/explain-python-worker-and-provisioning-time","wallMs":657406}
- shipped-in: `29784c10021e`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `python3 product/yampdf/bindings/python/tests/test_errors.py` and review the README statement against the order of _worker_cmd and _execute_worker, default timeout signatures, and separately bounded asset download in worker_assets.py.
- Run `bun run validate` and confirm only the Python README changed.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T03:39:28.196Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-138db9c4-all/work"}
