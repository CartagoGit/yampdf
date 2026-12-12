---
id: x-35178a43
title: "Make Preview merge cancellation fixture diagnose worker startup and clean up"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T04:42:15.104Z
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
- **Status**: review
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
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- criterion-evidence: 2 fail apps/preview/tests/merge-session.spec.ts @fd6d089
- criterion-evidence: 3 fail apps/preview/tests/merge-session.spec.ts @fd6d089

## acceptance

- `bun test apps/preview/tests/merge-session.spec.ts -t 'cancelling an active merge worker preserves the previously published PDF'` passes repeatedly with the cached worker and engine.
- `apps/preview/tests/merge-session.spec.ts` reports startup versus stdin-end failure separately, captures an early response or request error, and has no unhandled teardown ECONNRESET.
- `apps/preview/tests/merge-session.spec.ts` still verifies positive child PID, cancellation response rejection, child process death within a bounded wait, and unchanged previously published PDF bytes/hash and revision.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-12T04:42:19.974Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-35178a43-all/work"}
