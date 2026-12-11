---
id: x-4fd388ab
title: "Cancel an in-flight Preview merge without replacing the displayed PDF"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:22:15.010Z
---

# x-4fd388ab — Cancel an in-flight Preview merge without replacing the displayed PDF

## goal

Keep the Preview HTTP request loop responsive during local PDF merge and publish only a live result owned by the displayed generation.

## why

Latest audit Y06 was confirmed: the bounded upload is asynchronous, but the subsequent merge uses synchronous native transport and can replace finalSession after the browser abandoned the operation. Existing TypeScript worker transport already supports asynchronous local execution and can share parsing and metrics with the synchronous caller.

## non-goals

- Keep the existing merge order, resource ceiling, public synchronous SDK API, output metrics and exact viewer-only publication model.
- Do not change final render or draft scheduling in this slice. No scan of unrelated processes or new runtime dependency.

## slices

- global_gate: none

### S1 — Await the existing framed worker and protect merge publication ownership
- **Status**: pending
- **Files**: `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/ts/test/async-repeat.spec.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/merge-session.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse the direct bounded async TypeScript worker and one merge request and frame-validator implementation for both routes. Stop only the owned local native worker on request cancellation and verify it closes. Keep the one merge admission reservation through upload, work and publish. Recheck both the signal and expected displayed revision before native work and after the awaited result and before publication. Keep the previously published PDF and its source when a merge is cancelled, stale or invalid.
- acceptance:
  - "`bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts apps/preview/tests/merge-session.spec.ts --bail` verifies real worker metrics and merge order, active worker cancellation and reaping, no stale publication, and the unchanged previous generation bytes."
  - "`bun run typecheck` and `bun run validate` exit 0 in the exact implementation worktree."
- criterion-evidence: 1 fail product/yampdf/bindings/ts/test/async-repeat.spec.ts @4b3620f
- ledger: {"activeMs":289334,"agent":"gpt-6.2-sol","at":"2026-12-11T20:53:50.334Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-4fd388ab-S1/cancel-preview-merge-without-stale-publish","wallMs":2178334}
- shipped-in: `c37074735f98`

## acceptance

- `bun test product/yampdf/bindings/ts/test/async-repeat.spec.ts apps/preview/tests/merge-session.spec.ts --bail` verifies real worker metrics and merge order, active worker cancellation and reaping, no stale publication, and the unchanged previous generation bytes.
- `bun run typecheck` and `bun run validate` exit 0 in the exact implementation worktree.
