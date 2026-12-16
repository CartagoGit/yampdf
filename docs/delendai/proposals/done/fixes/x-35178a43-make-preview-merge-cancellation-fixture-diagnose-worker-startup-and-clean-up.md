---
id: x-35178a43
title: "Make Preview merge cancellation fixture diagnose worker startup and clean up"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T04:42:15.104Z
shipped-in:
  - "ba8752a02a2f"
---

# x-35178a43 — Make Preview merge cancellation fixture diagnose worker startup and clean up

## goal

Make the active merge cancellation test distinguish worker startup from stdin completion and always settle its request before server teardown while preserving proof that the previous PDF remains published and the worker exits.

## why

Hosted CI on develop timed out waiting for the worker PID marker before cancellation began. Because the fixture writes only after stdin ends and teardown closes the server with an outstanding fetch, the current failure cannot distinguish spawn from input completion and adds a secondary unhandled ECONNRESET.

## non-goals

- Do not change Preview production merge routing, worker cancellation behavior, or publication logic.
- Do not change the TypeScript worker parity fixture or run hosted workflows.

## slices

- global_gate: none

### S1 — Make Preview merge cancellation failure diagnosable
- **Status**: done
- **Files**: `apps/preview/tests/merge-session.spec.ts`
- **Gate**: e2e
- **Decisions**: Write a startup PID marker when the fixture process begins and a separate marker on stdin end; publish the PID atomically and validate it as a positive safe integer. Observe early fetch responses/errors while waiting. In finally abort and settle the request before restoring the environment, deleting temporary files, and stopping the server. Retain the assertions for previous PDF bytes/hash/revision and actual worker death, using bounded waits.
- acceptance:
  - "`bun test apps/preview/tests/merge-session.spec.ts -t 'cancelling an active merge worker preserves the previously published PDF'` passes repeatedly with the cached worker and engine."
  - "`apps/preview/tests/merge-session.spec.ts` reports startup versus stdin-end failure separately, captures an early response or request error, and has no unhandled teardown ECONNRESET."
  - "`apps/preview/tests/merge-session.spec.ts` still verifies positive child PID, cancellation response rejection, child process death within a bounded wait, and unchanged previously published PDF bytes/hash and revision."
- criterion-evidence: 1 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- criterion-evidence: 2 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- criterion-evidence: 3 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- ledger: {"activeMs":43496,"agent":"gpt-6-luna","at":"2026-12-12T05:12:58.496Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-35178a43-S1/make-preview-merge-cancellation-fixture-diagnose","wallMs":1082496}
- shipped-in: `e783ed7a9a9d`
- criterion-evidence: 1 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- criterion-evidence: 2 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- criterion-evidence: 3 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: glm-5.3-flash
- criterion-evidence: 1 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- criterion-evidence: 2 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- criterion-evidence: 3 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- criterion-evidence: 1 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- criterion-evidence: 2 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- criterion-evidence: 3 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- review-log: approved by glm-5.3-flash — verified at ba8752a02a2f, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) Three consecutive green runs in this review unit at its current head (which contains the re-delivery ba8752a02a2f): 0 fail each, 8 expect() calls per run, exit… (2) Lines 216-219 wait the startup marker and the stdin-end marker with SEPARATE named failures; lines 36-41 capture early responses/errors ('Merge request respond… (3) Line 218 asserts Number.isSafeInteger(pid) && pid > 0 && pid !== process.pid; line 222 asserts the pending request rejects with AbortError; lines 226-230 poll … — Independent reviewer (implementer gpt-6-luna; re-delivery ba8752a02a2f refined the same file after e783ed7a9a9d — my gate runs executed against the current head containing it, so the evidence certifies the re-delivered state). The fixture distinguishes worker startup from stdin completion (separate PID and stdin-ended markers with named timeouts), observes the request outcome during the wait, and settles the aborted request before teardown — three repeated green runs with no unhandled ECONNRESET, all previous-publication assertions retained (positive safe-integer PID, AbortError rejection, bounded child-death wait, unchanged bytes/hash/revision). The implementation-time criterion-evidence 'fail @fd6d089' lines were WIP records at an intermediate commit. validate PASS 0 run in this unit; non-goals hold (only the test fixture changed).

## acceptance

- `bun test apps/preview/tests/merge-session.spec.ts -t 'cancelling an active merge worker preserves the previously published PDF'` passes repeatedly with the cached worker and engine.
- `apps/preview/tests/merge-session.spec.ts` reports startup versus stdin-end failure separately, captures an early response or request error, and has no unhandled teardown ECONNRESET.
- `apps/preview/tests/merge-session.spec.ts` still verifies positive child PID, cancellation response rejection, child process death within a bounded wait, and unchanged previously published PDF bytes/hash and revision.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-12T04:42:19.974Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-35178a43-all/work"}
