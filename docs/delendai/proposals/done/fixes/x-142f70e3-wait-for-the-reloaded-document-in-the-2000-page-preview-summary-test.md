---
id: x-142f70e3
title: "Wait for the reloaded document in the 2000-page Preview Summary test"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T00:37:53.834Z
shipped-in:
  - "4b59991a8122"
---

# x-142f70e3 — Wait for the reloaded document in the 2000-page Preview Summary test

## goal

Read restored PDF metadata, clipboard content, and project ZIP from the new owned browser document after a full reload.

## why

Hosted run 49681233454 could accept the ready state of the old document and then click the Summary tab while the new document was mounting. The test should bind restoration and export assertions to the new ready navigation generation.

## non-goals

- Changing Preview behavior or hosted release checks

## slices

- global_gate: none

### S1 — Bind restored Summary assertions to the next owned document
- **Status**: done
- **Files**: `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern="2000-page viewer mounts" --bail` verifies the bounded real 2000-page PDF viewer and the identical clipboard and ZIP exports after a new browser navigation generation."
  - "`bun run validate` passes."
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @6391c2e
- ledger: {"activeMs":429951,"agent":"gpt-6.2-sol","at":"2026-12-16T00:48:54.951Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-142f70e3-S1/wait-for-the-reloaded-document-in-the-2000-page","wallMs":429951}
- shipped-in: `4b59991a8122`
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @6391c2e
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @6391c2e
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @6391c2e
- review-log: approved by gpt-5.6-luna — verified at 4b59991a8122, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Exact focused performance test passed 1/1 after 124.5s, 22 expectations; bounded 2000-page viewer, reload navigation generation, Summary and identical clipboar… (2) bun run validate passed. — Authentic Luna review of exact canonical delivery 024ffe4c01720cce7375480675aa2c8ff6eae26e. The prior CI race is covered by waiting for the new owned CDP document before restored Summary reads; no production code changed.

## acceptance

- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern="2000-page viewer mounts" --bail` verifies the bounded real 2000-page PDF viewer and the identical clipboard and ZIP exports after a new browser navigation generation.
- `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T00:37:59.219Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-142f70e3-all/work"}
