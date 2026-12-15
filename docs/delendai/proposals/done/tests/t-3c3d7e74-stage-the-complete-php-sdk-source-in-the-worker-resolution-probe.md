---
id: t-3c3d7e74
title: "Stage the complete PHP SDK source in the worker-resolution probe"
kind: test
status: done
type: proposal
track: ci
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T07:40:43.695Z
shipped-in:
  - "7cad1c33b006"
---

# t-3c3d7e74 — Stage the complete PHP SDK source in the worker-resolution probe

## goal

Check the real PHP constructor and stable unavailable-worker diagnostics from an isolated SDK fixture with the complete packaged source closure.

## why

The local PHP toolbox contract caught three failures in the isolated worker-resolution probe. It copies only Client.php, which now requires the generated WorkerEnvironmentConstant.php beside it, and discards the child stderr. The installed real PHP SDK and rendering parity already pass.

## non-goals

- Change the PHP worker resolver, allowed environment or package content.
- Change the release scope or package versions.

## slices

- global_gate: none

### S1 — Copy packaged sources and fail visibly on probe startup errors
- **Status**: done
- **Files**: `product/yampdf/bindings/php/tests/contract.php`
- **Gate**: type
- **Decisions**: Copy the PHP SDK source files as regular files into the existing temporary no-worker layout, run the probe with the exact current PHP interpreter, and surface child startup failures. Preserve the two assertions that invalid explicit worker paths give ENGINE_UNAVAILABLE even with a packaged fallback present.
- acceptance:
  - "`bun run validate` and `bun run typecheck` exit 0."
  - "`php product/yampdf/bindings/php/tests/contract.php` in the project toolbox with the admitted native worker exits 0 and checks isolated worker resolution, no fallback on invalid override and complete scratch cleanup."
- ledger: {"activeMs":235603,"agent":"gpt-6-luna","at":"2026-12-14T07:48:23.603Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/t-3c3d7e74-S1/php-sdk-probe-closure","wallMs":235603}
- shipped-in: `7cad1c33b006`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 7cad1c33b006, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) bunx tsc --noEmit exit 0 and bun run validate PASS exit 0 in G40 at shipped-in 7cad1c33b006 (2) Ran the exact command inside yampdf-toolbox:latest with YAMPDF_WORKER pointing at the units freshly built admitted native worker and YAMPDF_CHROME at the provi… — Candidate 7cad1c33b006 verified ancestor of G40 HEAD. Single-file slice (product/yampdf/bindings/php/tests/contract.php). The contract run saw zero orphan engines and its scratch tree cleanup assertion passed inside the containerised /proc scope. Gate type satisfied: validate exit 0, typecheck exit 0.

## acceptance

- `bun run validate` and `bun run typecheck` exit 0.
- `php product/yampdf/bindings/php/tests/contract.php` in the project toolbox with the admitted native worker exits 0 and checks isolated worker resolution, no fallback on invalid override and complete scratch cleanup.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T07:40:50.410Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/t-3c3d7e74-all-G7/php-sdk-probe-closure"}
