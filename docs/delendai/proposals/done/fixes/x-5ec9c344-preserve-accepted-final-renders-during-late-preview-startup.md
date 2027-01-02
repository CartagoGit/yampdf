---
id: x-5ec9c344
title: "Preserve accepted final renders during late Preview startup"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:47:41.869Z
shipped-in:
  - "68b64d00d9e8"
---

# x-5ec9c344 — Preserve accepted final renders during late Preview startup

## goal

Prevent Preview's delayed capability initialization from cancelling an already accepted user render, while preserving cancellation caused by later user edits or replacement renders.

## why

A deterministic browser probe delayed `/api/capabilities`, started an opted-in 200,000-repeat file-backed render while that request was pending, and released startup. The final render request began at CDP 304 ms and was aborted at 472 ms when startup resumed into `scheduleProjectionValidation(false)` and `previewCommand.cancelPending()`. No publication or session resulted and the UI remained Rendering. The same 400,000-page worker output is fast in direct renderer testing; this is a Preview startup ownership race, not a worker throughput limit. The race follows the file-backed range feature in f-e1e537b6.

## non-goals

- Do not weaken intentional cancellation when the user edits inputs or replaces the active final render.
- Do not change native rendering, file-backed publication, range bounds, or the large-output opt-in contract.

## slices

- global_gate: none

### S1 — Keep startup validation from cancelling an accepted render
- **Status**: done
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: The default projection runtime comes from DEFAULT_DOCUMENT_STATE.projectionRuntime. documentStatePatch uses this fallback before capability loading, and catalog population retains it if supported; this avoids a second hard-coded default and avoids changing the document token when the catalog fills an initially empty select. The 400,000-page viewer assertion remains unchanged. Its no-delay baseline passed separately; the delayed-startup 400,000-page probe had exposed server publication without mounted sheets because late sdkLang hydration invalidated the token. The focused regression checks full viewer publication, summary and immutable export on a small actual render, while the delayed 400,000-page scenario remains targeted confirmation.
- acceptance:
  - "bun test apps/preview/tests/performance.spec.ts --bail --test-name-pattern 'late capability startup preserves an accepted file-backed render' passes with capabilities held while the user render starts; startup preserves the canonical default runtime and document token; AbortSignal remains live; user values remain unchanged; viewer mounts a canvas; final summary is available; open/download URLs share the publication and both SHA-256 digests match the immutable session receipt."
  - "bun test apps/preview/tests/preview-command-timing.spec.ts apps/preview/tests/preview-ui.unit.spec.ts --bail passes and existing cancellation/source ownership behavior remains intact."
  - "bun run typecheck and bun run validate pass."
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @e637b32
- criterion-evidence: 2 pass apps/preview/tests/preview-command-timing.spec.ts @e637b32
- ledger: {"activeMs":1409848,"agent":"gpt-6-luna","at":"2026-12-14T21:27:45.848Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-5ec9c344-all/preserve-render-during-capability-startup","wallMs":2394848}
- shipped-in: `68b64d00d9e8`
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @e637b32
- criterion-evidence: 2 pass apps/preview/tests/preview-command-timing.spec.ts @e637b32
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @e637b32
- criterion-evidence: 2 pass apps/preview/tests/preview-command-timing.spec.ts @e637b32
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @e637b32
- criterion-evidence: 2 pass apps/preview/tests/preview-command-timing.spec.ts @e637b32
- review-log: approved by mai-code-2-flash — verified at 68b64d00d9e8, validate exit 0 and tests 26/26 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in the g83 review worktree at the tree containing delivery 68b64d00d9e8 (ancestor of HEAD) with the pinned managed engine provisioned (… (2) Ran exactly as declared: exit 0, 25 pass, 0 fail (2044 expect calls across the two files) — command timing and UI unit suites green, covering the existing canc… (3) Both ran exactly as declared in the same worktree: exit 0 — bun run typecheck and bun run validate ('validate: PASS'). — Delivery 68b64d00d9e8 verified in studio-controller.service.ts + performance.spec.ts: a late capability startup no longer discards an accepted file-backed render — the user render proceeds, the canonical runtime/document token survives the startup, cancellation stays live and source ownership is unchanged (25 timing/UI unit tests). All gates first-attempt green. A failure in files the slice did not touch would not be the slice's; none occurred.

## acceptance

- bun test apps/preview/tests/performance.spec.ts --bail --test-name-pattern 'late capability startup preserves an accepted file-backed render' passes with capabilities held while the user render starts; startup preserves the canonical default runtime and document token; AbortSignal remains live; user values remain unchanged; viewer mounts a canvas; final summary is available; open/download URLs share the publication and both SHA-256 digests match the immutable session receipt.
- bun test apps/preview/tests/preview-command-timing.spec.ts apps/preview/tests/preview-ui.unit.spec.ts --bail passes and existing cancellation/source ownership behavior remains intact.
- bun run typecheck and bun run validate pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T20:47:50.880Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-5ec9c344-all/preserve-render-during-capability-startup"}
