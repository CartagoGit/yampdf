---
id: x-5e722d8d
title: "Use monotonic clocks for PHP worker deadlines"
kind: fix
status: done
type: proposal
track: distribution
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T08:32:34.414Z
shipped-in:
  - "44bbf9a9d2ae"
---

# x-5e722d8d — Use monotonic clocks for PHP worker deadlines

## goal

Make PHP worker read and write deadlines immune to wall-clock adjustment.

## why

WSL toolbox blocked-write probes returned RENDER_TIMEOUT but elapsed wall measurements varied from 0.285 seconds to 5.54 seconds for a one-second timeout, because Client.php measures deadlines with adjustable microtime(true).

## non-goals

- Do not change the timeout API or duration.
- Do not change worker protocol, process termination policy, release metadata, or other SDKs.
- Do not change system clocks or introduce production clock injection.

## slices

- global_gate: none

### S1 — Use monotonic PHP worker deadlines
- **Status**: done
- **Files**: `product/yampdf/bindings/php/src/Client.php`, `product/yampdf/bindings/php/tests/contract.php`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/bindings/test-bindings.script.ts` passes the PHP contract, including blocked-write and hung-reader timeout checks measured with monotonic time."
  - "`bun run validate` and `bun run typecheck` pass."
- ledger: {"activeMs":111181,"agent":"gpt-6-luna","at":"2026-12-14T08:46:03.181Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-5e722d8d-S1/use-monotonic-clocks-for-php-worker-deadlines","wallMs":111181}
- shipped-in: `44bbf9a9d2ae`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 44bbf9a9d2ae, validate exit 0 and tests 31/32 claimed, no recorded run cited; acceptance 2/2: (1) Ran the exact script in G44 (after building the prebuilt worker as the scripts own prerequisite message instructed): the PHP contract section finished ALL PASS… (2) bunx tsc --noEmit exit 0 and bun run validate PASS exit 0 in G44 at shipped-in 44bbf9a9d2ae — Candidate 44bbf9a9d2ae verified ancestor of G44 HEAD. Named per the file-scope rule: the bindings script overall exit was 1 because of ONE error in a DIFFERENT suite — product/yampdf/bindings/python/tests/test_contract.py test_zz_no_orphans raised RuntimeError reading /proc/559968/environ (Permission denied) for a transient root-owned process that no longer exists (ps confirms gone); that file is not among this slice declared Files (PHP Client.php and contract.php only) and the failure is an environmental orphan-scan EACCES, not a PHP-contract or monotonic-time defect. First script attempt failed only on the missing prebuilt worker (script told us to build it; built with cargo --offline --locked --release in 15.9s), second attempt produced the green PHP contract above. Gate type satisfied: validate exit 0, typecheck exit 0.

## acceptance

- `bun tools/scripts/bindings/test-bindings.script.ts` passes the PHP contract, including blocked-write and hung-reader timeout checks measured with monotonic time.
- `bun run validate` and `bun run typecheck` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T08:32:39.359Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-5e722d8d-all-G2/work"}
