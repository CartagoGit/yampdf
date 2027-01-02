---
id: x-1efd2283
title: "Record a certified npm publication after an attachment-only retry"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T20:41:47.547Z
shipped-in:
  - "265f300a7854"
---

# x-1efd2283 — Record a certified npm publication after an attachment-only retry

## goal

Allow the original successful npm publication attempt to be recorded once the same certified workflow completes its release attachment in a later attempt.

## why

A registry tarball can propagate after the attachment job times out. GitHub reruns that job while reflecting the already completed publisher with new job identifiers. The registrar currently requires success of the original workflow and refuses the exact release evidence after this recovery.

## non-goals

- Publishing packages, retrying workflows, changing public tags or editing a release ledger as part of this fix.
- Recovering a failed or repeated publication or any failure outside the release attachment job.

## slices

- global_gate: none

### S1 — Bind the original publisher and candidate to a completed attachment-only retry
- **Status**: done
- **Files**: `tools/scripts/release/engine/record-npm.script.ts`, `tools/scripts/release/engine/tests/record-npm.spec.ts`
- **Gate**: type
- **Decisions**: Inspect the latest attempt only for an original attachment-only failure. Verify exact workflow identity and completed job and step evidence. Use the original publisher timestamps and artifact even when the later attempt reflects the publisher under a different job ID. Retain the successful attachment attempt separately and reuse the existing public bytes, lifecycle and ledger checks.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts --bail`. An attachment-only retry can record the original successful publication, keeps its exact artifact and published timestamp, preserves the normal path and remains byte-idempotent on replay. Unrelated failures, a second publisher execution, incomplete evidence, mismatched identities and invalid registry data refuse without writing."
  - "Run `bun run typecheck` and `bun run validate`."
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-npm.spec.ts @bd63913
- ledger: {"activeMs":124545,"agent":"gpt-6.2-sol","at":"2026-12-15T20:48:31.545Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1efd2283-S1/record-a-certified-npm-publication-after-an","wallMs":124545}
- shipped-in: `265f300a7854`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-npm.spec.ts @bd63913
- review-log: approved by gpt-5.6-luna — verified at 265f300a7854, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 2/2: (1) fresh owned suite 29 pass, 0 fail, 145 expect calls; retained live E2E logs show original attempt 1 plus attachment retry 2, only attach job executed, second p… (2) fresh typecheck and validate PASS — Approved as genuine gpt-5.6-luna. Exact source 265f300a7854907527013e94d03108333be3a9ae, canonical delivery e82ad093. Real GitHub npm publication evidence was checked without mocks: original publisher authority is retained, retry is attachment-only, and replay is byte-idempotent. No second publisher execution or package publication performed by this review.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/record-npm.spec.ts --bail`. An attachment-only retry can record the original successful publication, keeps its exact artifact and published timestamp, preserves the normal path and remains byte-idempotent on replay. Unrelated failures, a second publisher execution, incomplete evidence, mismatched identities and invalid registry data refuse without writing.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T20:41:54.026Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-1efd2283-all/work"}
