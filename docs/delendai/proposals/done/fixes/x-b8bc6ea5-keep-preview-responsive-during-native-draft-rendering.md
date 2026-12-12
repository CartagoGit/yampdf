---
id: x-b8bc6ea5
title: "Keep Preview responsive during native draft rendering"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T07:36:13.871Z
shipped-in:
  - "b19d3477f237"
---

# x-b8bc6ea5 — Keep Preview responsive during native draft rendering

## goal

The local Preview host serves session and interface requests while the native core renders a draft PDF.

## why

On the canonical Report template, an unrelated session request scheduled after 20 ms only ran after the draft finished around 2.7 s. Both render and inspection currently block the loopback server event loop.

## non-goals

- Keep the same native engine, draft route contract and final publication flow.

## slices

- global_gate: none

### S1 — Run native draft generation and inspection off the HTTP event loop
- **Status**: done
- **Files**: `apps/preview/src/server/preview.script.ts`, `new:apps/preview/src/server/draft-render.service.ts`, `new:apps/preview/src/server/draft-render.worker.ts`, `new:apps/preview/src/server/preview-pdf.service.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse the C ABI, native inspection contract and managed renderer. A single reusable local worker runs one draft at a time with a bounded waiting queue. Discard aborted waiters and reject overflow without changing final session state. Retain the current native deadlines and shut down the worker after active native cleanup.
- acceptance:
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern "report draft leaves|draft queue rejects"` proves real draft responsiveness, unchanged session revision, bounded queue and cancellation."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @2996ee1
- ledger: {"activeMs":373999,"agent":"gpt-6.2-sol","at":"2026-12-11T07:45:34.999Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-b8bc6ea5-S1/render-preview-drafts-off-event-loop","wallMs":373999}
- shipped-in: `e80e3523c485`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @2996ee1
- review-log: approved by gpt-5.6-luna — verified at b19d3477f237, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) 2 passed 0 failed exit 0 in the review worktree AFTER merging origin/develop (so against b19d3477f237's tree): 'a report draft leaves session requests responsi… (2) typecheck exit 0; validate PASS exit 0, same tree — Both criteria verified in the review worktree against the re-delivery b19d3477f237 (my merge of origin/develop included it before the run): draft rendering stays off the HTTP event loop with session requests answered during native drafts, bounded queue rejects excess work and frees cancellations, typecheck and validate clean
- review-attribution: gpt-6.2-sol from commit b19d3477f237 names refs/heads/wip/implement/gpt-6.2-sol/x-b8bc6ea5-S1/render-preview-drafts-off-event-loop (b19d3477f2373abd15eed71d7e3bbf5838635962), opened by gpt-5.6-luna

## acceptance

- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern "report draft leaves|draft queue rejects"` proves real draft responsiveness, unchanged session revision, bounded queue and cancellation.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T07:36:16.518Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-b8bc6ea5-all/keep-preview-responsive-during-native-drafts"}
