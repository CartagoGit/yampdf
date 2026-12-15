---
id: x-c7ec26b6
title: "Synchronize Preview auxiliary cleanup fixtures with their child processes"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T06:45:49.195Z
shipped-in:
  - "987f59305a5367694552e92c7b124fb4a958cce3"
---

# x-c7ec26b6 — Synchronize Preview auxiliary cleanup fixtures with their child processes

## goal

Make the auxiliary process integration tests prove detached ownership and cleanup without relying on child startup scheduling.

## why

The complete Preview command on 5d6a63ac3 reached the detached pipe-holder test and failed because the cleanup correctly reaped the fixture after it had written its PID but before it wrote its ownership marker. The companion elapsed-time check also exceeded its 750 ms observation bound under host contention, then passed in isolation. Unreliable fixture setup prevents certification of unrelated Preview functionality.

## non-goals

- Change product timeouts, worker limits, process ownership, or platform cancellation behavior.

## slices

- global_gate: none

### S1 — Establish deterministic readiness before observing detached cleanup
- **Status**: done
- **Files**: `apps/preview/tests/preview.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'native auxiliary (output and deadlines|claims a detached pipe holder)' --timeout 60000` passes repeatedly and still proves exact error codes and deadline messages, the inherited ownership marker, detached child termination, and bounded returns well before the intentionally long-lived fixture could exit naturally."
  - "`bun run test:preview` passes at the current integration base. `bun run typecheck` and `delendai validate` pass."
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @30f85ce
- ledger: {"activeMs":541029,"agent":"gpt-6-luna","at":"2026-12-15T07:35:50.029Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-c7ec26b6-S1/preview-auxiliary-fixture","wallMs":2829029}
- shipped-in: `54e04bafa73f`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @30f85ce
- review-log: approved by mai-code-2-flash — verified at 987f59305a53, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Independently passed twice in G112: run 1 had 2 pass, 0 fail and 21 expect() calls with 880.94 ms for output/deadlines and 113.55 ms for detached-pipe-holder; … (2) G112 bun run typecheck passed. G112 delendai validate passed with validate: PASS and exit 0. The existing corrected isolated full-suite receipt at tree b25c321… — Reviewed G112 independently against exact first-parent merge 987f59305a5367694552e92c7b124fb4a958cce3. Exact focused command passed twice; typecheck and delendai validate passed. Existing 430/8/0 aggregate receipt at corrected isolated tree b25c3218a664a2aa8d9fb78f7408c25ab5815c85 retained explicitly as provenance only. Earlier aggregate preview-combined-full.log was unrelated failure after 259 cases on a Sass preference swatch invariant.

## acceptance

- `bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'native auxiliary (output and deadlines|claims a detached pipe holder)' --timeout 60000` passes repeatedly and still proves exact error codes and deadline messages, the inherited ownership marker, detached child termination, and bounded returns well before the intentionally long-lived fixture could exit naturally.
- `bun run test:preview` passes at the current integration base. `bun run typecheck` and `delendai validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T06:45:59.577Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-c7ec26b6-all-G2/work"}
