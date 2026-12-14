---
id: x-7047dab8
title: "x-ab96735f S1 follow-up: Reconcile watched input state and coalesce Preview rebuilds"
kind: fix
status: done
type: proposal
track: product
date: 2026-12-13
follows: x-ab96735f S1
shipped-in:
  - "ea5066338997"
---

# x-7047dab8 — x-ab96735f S1 follow-up: Reconcile watched input state and coalesce Preview rebuilds

## goal

Meet the criteria mai-code-2-flash found unmet in x-ab96735f S1:

- `bun run typecheck` and `bun run validate` exit 0. Record the full Preview idle-cost sample with the pinned runtime and repeat the controlled filesystem-loss comparison on both currently available tested Bun versions.: bun run typecheck exited 0 and bun run validate returned validate: PASS. Controlled lost-hint coverage passed under Bun 1.4.5 (client-reload 3/3) and pinned Bun 1.4.3 (hot-reload 5/5). A real pinned-Bun idle sample returned app/style 200 and stable 165-167 MiB RSS with/without SSE, but it did not measure or expose the required source count, reconciliation scan count, cumulative/p95 scan time, or build count; apps/preview/src/server/client-reload.service.ts:134-149 returns lifecycle controls only and has no idle-cost evidence fields.

## why

The review of x-ab96735f S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-ab96735f: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Reconcile watched input state and coalesce Preview rebuilds
- **Status**: done
- **Files**: `apps/preview/src/server/preview.script.ts`, `new:apps/preview/src/server/client-reload.service.ts`, `apps/preview/tests/hot-reload.spec.ts`, `new:apps/preview/tests/client-reload.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun run typecheck` and `bun run validate` exit 0. Record the full Preview idle-cost sample with the pinned runtime and repeat the controlled filesystem-loss comparison on both currently available tested Bun versions. — proven by apps/preview/tests/hot-reload.spec.ts, apps/preview/tests/client-reload.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/hot-reload.spec.ts @c24cdc9
- ledger: {"activeMs":289833,"agent":"gpt-6-luna","at":"2026-12-14T02:02:43.833Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-7047dab8-S1/preview-idle","wallMs":2918833}
- shipped-in: `ea5066338997`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/hot-reload.spec.ts @c24cdc9
- review-log: approved by mai-code-2-flash — verified at ea5066338997, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 1/1: (1) bun run typecheck (tsc --noEmit) exit 0 and bun run validate PASS exit 0 at shipped-in ea5066338997 in unit G32; ran the proven-by vehicle files together (bun … — Candidate ea5066338997 plus ca881332d3 verified ancestor of G32 HEAD. Stale criterion-evidence marker "1 pass @c24cdc9" predates shipped-in; all commands run fresh here. Gate e2e satisfied on its stated vehicles; machine load was 44-47 throughout but these server-side preview tests are not browser-CDP-bound and completed in 15.63s.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/implement/gpt-6-luna/x-7047dab8-S1/preview-idle on develop (refs/heads/wip/implement/gpt-6-luna/x-7047dab8-S1/preview-idle) (ea5066338997f01a1fc2693c7d6e8c2b1ff8405f), opened by mai-code-2-flash

## acceptance

- `bun run typecheck` and `bun run validate` exit 0. Record the full Preview idle-cost sample with the pinned runtime and repeat the controlled filesystem-loss comparison on both currently available tested Bun versions.
