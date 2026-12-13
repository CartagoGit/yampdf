---
id: x-9d353f93
title: "Cancel superseded native Preview draft renders and reap their browsers"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T20:41:10.386Z
shipped-in:
  - "1d2c5a3bc377fb1b5f48133a2d274554cbac8e2b"
---

# x-9d353f93 — Cancel superseded native Preview draft renders and reap their browsers

## goal

Release an aborted active draft only after the native worker and its owned browser resources are gone, then admit the next draft with a clean slot.

## why

The current DraftRenderService rejects an active request when the browser cancels it, but its synchronous worker-thread native call keeps running and holds the only rendering slot. Killing only a subprocess PID could strand a Chromium descendant or its profile. The existing Y06 async worker framing and guarded publication give a basis for proving the owned lifetime independently.

## non-goals

- Keep final render staging, image evidence and committed PDF state independent from draft cancellation. Keep unverified platform process-tree behavior separate from the verified Linux proof.

## slices

- global_gate: none

### S1 — Use an owned render worker with a private temporary directory and a serialized slot
- **Status**: done
- **Files**: `apps/preview/src/server/draft-render.service.ts`, `apps/preview/src/server/draft-render.worker.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/performance.spec.ts`, `product/yampdf/bindings/ts/src/client.service.ts`
- **Gate**: e2e
- **Decisions**: Reuse the typed asynchronous worker framing from x-4fd388ab. Give active draft render and inspect work the same private temporary root, own the actual browser and worker lifetime, and keep the bounded queue until the owned process closes and cleanup completes. Verify real Linux ownership and register additional platform proof separately. Preserve the exact committed PDF bytes when a draft is aborted.
- acceptance:
  - "`bun test apps/preview/tests/performance.spec.ts --bail -t 'cancelling an active draft|draft queue rejects|report draft leaves'` proves an observed live browser is cancelled with no lingering request profile, replacement PDF geometry is correct, and the previous committed PDF is unchanged."
  - "`bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts --bail`, `bun run typecheck` and `bun run validate` preserve other worker ownership behavior."
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @e44539a
- criterion-evidence: 2 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @e44539a
- ledger: {"activeMs":44446,"agent":"gpt-6.2-sol","at":"2026-12-11T21:29:31.446Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-9d353f93-S1/own-and-cancel-across-draft-worker-and-browser","wallMs":44446}
- shipped-in: `7921b94f3dc6`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @e44539a
- criterion-evidence: 2 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @e44539a
- review-log: approved by mai-code-2-independent-reviewer — verified at 1d2c5a3bc377, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) After building/fetching the pinned worker and engine, the three performance patterns passed: report draft responsive, draft queue rejected excess/cancelled wor… (2) async-repeat passed 4/4; bun run typecheck passed; bun run validate passed. — Independent review verified the owned draft worker/cancellation behavior: all three performance patterns passed with the pinned worker and async ownership passed 4/4; typecheck and validate passed.
- review-attribution: gpt-6.2-sol from commit 1d2c5a3bc377 names refs/heads/wip/implement/gpt-6.2-sol/x-9d353f93-S1/own-and-cancel-across-draft-worker-and-browser (1d2c5a3bc377fb1b5f48133a2d274554cbac8e2b), opened by mai-code-2-independent-reviewer

## acceptance

- `bun test apps/preview/tests/performance.spec.ts --bail -t 'cancelling an active draft|draft queue rejects|report draft leaves'` proves an observed live browser is cancelled with no lingering request profile, replacement PDF geometry is correct, and the previous committed PDF is unchanged.
- `bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts --bail`, `bun run typecheck` and `bun run validate` preserve other worker ownership behavior.
