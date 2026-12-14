---
id: x-9ce02848
title: "Keep download statistics tests independent of published version changes"
kind: fix
status: review
type: proposal
track: distribution
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T04:30:50.659Z
---

# x-9ce02848 — Keep download statistics tests independent of published version changes

## goal

Keep the Downloads registry identity test valid when the release ledger records a new npm publication.

## why

After recording npm 0.11.5 in 32d3e9741, the Downloads spec failed at the live-ledger assertion because it expected 0.11.4. The collector correctly reported 0.11.5 and the new project tag. The explicit test fixture also covers historical 0.11.4 so that fixture remains meaningful.

## non-goals

- Changing registry collector behavior or the release ledger.

## slices

- global_gate: none

### S1 — Compare the real projection with the canonical publication receipt
- **Status**: review
- **Files**: `tools/scripts/package/downloads-collect.spec.ts`
- **Gate**: type
- **Decisions**: Resolve expectations for the repository ledger from that ledger and its verified npm receipt. Keep fixed values exclusively in intentionally synthetic historical fixtures. Preserve publication and provenance assertions.
- acceptance:
  - "`bun test tools/scripts/package/downloads-collect.spec.ts --bail` passes against the new public receipt and an explicit historical fixture."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 pass tools/scripts/package/downloads-collect.spec.ts @565897f
- ledger: {"activeMs":206774,"agent":"gpt-6-luna","at":"2026-12-14T04:36:47.774Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-9ce02848-S1/keep-download-statistics-tests-independent-of","wallMs":206774}
- shipped-in: `207b21595b1c`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/downloads-collect.spec.ts @565897f

## acceptance

- `bun test tools/scripts/package/downloads-collect.spec.ts --bail` passes against the new public receipt and an explicit historical fixture.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T04:30:56.905Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-9ce02848-all-G2/work"}
