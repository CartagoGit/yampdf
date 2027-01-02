---
id: x-d8dc64dc
title: "Rebuild released Pages when receipt benchmarks finish late"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T02:54:47.600Z
shipped-in:
  - "b81f15d062ee635a5f4ffdba78ba81659f9ca2ac"
---

# x-d8dc64dc — Rebuild released Pages when receipt benchmarks finish late

## goal

Prevent the public site from retaining comparisons for previous packages after a verified receipt refresh.

## why

Pages run 52666332467 served JS 0.19.2 and Python 0.18.2 while the matching benchmark workflow 52665379662 was still running. A develop Docs refresh cannot be deployed by Pages.

## non-goals

- Do not delay the initial Pages handoff, deploy a develop build or trigger hourly refreshes.

## slices

- global_gate: none

### S1 — Reconcile late benchmark evidence from a trusted receipt push
- **Status**: done
- **Files**: `.github/workflows/pages-release.yml`, `tools/scripts/ci/pages-release.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the protected release handoff only after successful same-repository benchmark pushes on develop with current release ledger changes. Skip stale, duplicate or already covered builds. Match dispatched Docs runs by new ID.
- acceptance:
  - "Run `bun test tools/scripts/ci/pages-release.spec.ts` with replayed event and stale identity checks."
  - "Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`."
- shipped-in: `a4fb2d2bea58`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at b81f15d062ee, validate exit 0 and tests 269/269 claimed, no recorded run cited; acceptance 2/2: (1) 269 gate tests passed, including replayed workflow-run, stale identity, and Docs dedup checks. (2) bun tools/scripts/ci/workflows.script.ts and bun run validate passed. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer06-retest.log plus verified local gates on db923be67

## acceptance

- Run `bun test tools/scripts/ci/pages-release.spec.ts` with replayed event and stale identity checks.
- Run `bun tools/scripts/ci/workflows.script.ts` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":117292,"agent":"gpt-6.3-astra","at":"2026-12-30T02:54:54.585Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-d8dc64dc-all/late-benchmark-handoff","wallMs":117292}
