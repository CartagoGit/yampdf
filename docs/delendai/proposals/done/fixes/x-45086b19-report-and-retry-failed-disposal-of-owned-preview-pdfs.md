---
id: x-45086b19
title: "Report and retry failed disposal of owned Preview PDFs"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T09:04:01.555Z
shipped-in:
  - "e4cb65d77bb38e4dcd86e9295bbf82692e2af4e1"
---

# x-45086b19 — Report and retry failed disposal of owned Preview PDFs

## goal

Make disposal of a retired file-backed Preview publication truthful, repeatable and safe while existing readers finish.

## why

At exact develop 36c996900, an unprivileged Linux probe rendered an owned two-page repeat and removed write permission on its private directory. Both the first release and a retry after restoring permission resolved while the directory remained and two EACCES rejections escaped. The audited no-error reader barrier still works. The current implementation memoizes a rejected removal promise, then resolves the separate release waiter in finally and drops the promise returned by finally.

## non-goals

- Change user-supplied output files or release limits
- Retire the current published PDF on a new render failure
- Retry permission failures indefinitely

## slices

- global_gate: none

### S1 — Keep the reader barrier and settle disposal from the real removal result
- **Status**: done
- **Files**: `apps/preview/src/server/local-repeat-worker.service.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/file-publication.spec.ts`
- **Gate**: e2e
- **Decisions**: Retire immediately so no new stream can start. Wait for actual owned stream close, including cancellation, and share one removal attempt across concurrent releases. Resolve only on success and allow a new explicit release after failure. Use bounded filesystem retries and one explicit delayed EACCES retry before production callers report a persistent error. The first independent review identified that retrying only when a caller retained the publication missed real server callers. Consume and report cleanup failures in server replacement and stop paths without overwriting the original render or stale-session error. Keep filesystem diagnostics at the Preview server boundary and avoid global exception handling. Reproduce permission failure using only a private test directory, restore its permissions in finally, and keep the existing real-worker reader and range tests.
- acceptance:
  - "`bun test apps/preview/tests/file-publication.spec.ts --bail` proves release waits for active streams, closes on cancellation, coalesces concurrent callers, rejects a denied cleanup without an unhandled rejection, and completes a single release call when permissions are restored during its bounded retry. The same setup without the bounded retry must fail."
  - "`bun test apps/preview/tests/file-publication.spec.ts --bail` proves the exact current Preview publication still serves its own body and ranges while prior files retire and that render failures keep the existing session."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/file-publication.spec.ts @4e3ee80
- criterion-evidence: 2 fail apps/preview/tests/file-publication.spec.ts @4e3ee80
- ledger: {"activeMs":128490,"agent":"gpt-6.2-sol","at":"2026-12-13T09:09:55.490Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-45086b19-S1/report-and-retry-failed-disposal-of-owned","wallMs":128490}
- shipped-in: `bd36115cbf74`
- criterion-evidence: 1 fail apps/preview/tests/file-publication.spec.ts @4e3ee80
- criterion-evidence: 2 fail apps/preview/tests/file-publication.spec.ts @4e3ee80
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 fail apps/preview/tests/file-publication.spec.ts @4e3ee80
- criterion-evidence: 2 fail apps/preview/tests/file-publication.spec.ts @4e3ee80
- criterion-evidence: 1 fail apps/preview/tests/file-publication.spec.ts @4e3ee80
- criterion-evidence: 2 fail apps/preview/tests/file-publication.spec.ts @4e3ee80
- review-log: approved by deepseek-v4.1-flash — verified at e4cb65d77bb3, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 3/3: (1) Ran once with the native worker built; 6 passed, 0 failed, including reports denied disposal and retries after permissions are restored. (2) Same single run; 6/6 passed including publishes the explicit repeat through the real HTTP range contract and private output ownership. (3) bun run typecheck exited 0; bun run validate exited 0 with validate: PASS. — Approved x-45086b19 S1 at current delivery e4cb65d77bb3 (no src/test delta over bd36115cbf74): file-publication spec 6/6, typecheck and validate pass.

## acceptance

- `bun test apps/preview/tests/file-publication.spec.ts --bail` proves release waits for active streams, closes on cancellation, coalesces concurrent callers, rejects a denied cleanup without an unhandled rejection, and completes a single release call when permissions are restored during its bounded retry. The same setup without the bounded retry must fail.
- `bun test apps/preview/tests/file-publication.spec.ts --bail` proves the exact current Preview publication still serves its own body and ranges while prior files retire and that render failures keep the existing session.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T09:04:08.799Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-45086b19-all/work"}
