---
id: x-0e6b1387
title: "Measure PHP worker deadlines on a monotonic clock"
kind: fix
status: ready
type: proposal
track: bindings
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T15:24:15.758Z
---

# x-0e6b1387 — Measure PHP worker deadlines on a monotonic clock

## goal

Measure the configured worker transport deadline independently of wall-clock changes, for both blocked writes and delayed replies.

## why

On an exact develop replay the PHP suite reported RENDER_TIMEOUT but the blocked-write timing assertion failed. A local toolbox probe recorded both clocks: one 300 kB trial gave 6561 ms monotonic and 5131 ms wall elapsed. The current transport computes and checks the same deadline with microtime(true). Scheduler latency may also contribute, so fix the time source without asserting wall-clock divergence explains the entire delay.

## non-goals

- Change the PHP API or timeout diagnostic codes
- Relax timing assertions or guarantee progress while the process cannot run

## slices

- global_gate: none

### S1 — Use a monotonic deadline for the PHP write and read loops
- **Status**: pending
- **Files**: `product/yampdf/bindings/php/src/Client.php`, `product/yampdf/bindings/php/tests/contract.php`
- **Gate**: e2e
- **Decisions**: Use PHP hrtime for duration and preserve existing process-group cleanup and error handling. Add a separate-process contract probe that perturbs wall time for the transport while proving both existing timeout paths return RENDER_TIMEOUT. Measure existing integration thresholds on the monotonic clock without widening them.
- acceptance:
  - "`bun tools/scripts/bindings/test-bindings.script.ts php` proves wall-clock independence, bounded write and reply timeouts and unchanged ordinary PHP binding behavior."
  - "`bun run validate` exits 0."

## acceptance

- `bun tools/scripts/bindings/test-bindings.script.ts php` proves wall-clock independence, bounded write and reply timeouts and unchanged ordinary PHP binding behavior.
- `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T15:24:22.163Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-0e6b1387-all/php-monotonic-worker-deadline"}
