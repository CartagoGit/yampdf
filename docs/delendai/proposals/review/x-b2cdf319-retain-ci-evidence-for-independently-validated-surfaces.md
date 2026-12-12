---
id: x-b2cdf319
title: "Retain CI evidence for independently validated surfaces"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T18:00:35.264Z
---

# x-b2cdf319 — Retain CI evidence for independently validated surfaces

## goal

Allow a future integration candidate to reuse qualifying unchanged surface evidence from a completed push even when its sibling surface failed.

## why

Several exact GitHub runs completed core or Preview successfully but failed a different suite. The current workflow throws before writing the partial certification artifact and repeats earlier work on corrected candidates.

## non-goals

- Keep the aggregate certification gate and promotion requirements intact. Existing failed runs without an audit artifact remain ineligible.

## slices

- global_gate: none

### S1 — Publish bounded audit evidence and verify exact run attempts before reuse
- **Status**: pending
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: e2e
- **Decisions**: Write partial audit evidence only after the changes and gate jobs pass. Match the GitHub workflow, integration branch, complete run attempt, exact candidate ancestry, audit record and every required job. Keep existing successful artifacts compatible through their exact per-surface record. Bound archive extraction and reject missing, stale or mismatched evidence.
- acceptance:
  - "`bun test tools/scripts/ci/ --bail` proves failed siblings do not prevent eligible reuse and missing artifact, unsuccessful gates, SHA, attempt and job mismatch all fail closed."
  - "`bun tools/scripts/ci/workflows.script.ts` proves incomplete certification still fails and archives installable evidence only after the successful validation gate."
  - "Offline verification using `gh run download 48814916119 --name yampdf-certification-v1-1` and the matching GitHub run-attempt jobs accepts all three genuine successful records from the existing artifact, whose top level lacks sourceRun."
  - "`bun run typecheck` and `bun run validate` exit zero."
- shipped-in: `07c89f609e45`
- ledger: {"activeMs":463529,"agent":"gpt-6.2-sol","at":"2026-12-12T08:15:49.529Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-b2cdf319-S1-G2/retain-ci-evidence-for-independently-validated","wallMs":2305529}
- ledger: {"activeMs":63885,"agent":"gpt-6.2-sol","at":"2026-12-11T19:30:24.885Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-b2cdf319-S1/reuse-proven-ci-surface-receipts","wallMs":63885}

## acceptance

- `bun test tools/scripts/ci/ --bail` proves failed siblings do not prevent eligible reuse and missing artifact, unsuccessful gates, SHA, attempt and job mismatch all fail closed.
- `bun tools/scripts/ci/workflows.script.ts` proves incomplete certification still fails and archives installable evidence only after the successful validation gate.
- Offline verification using `gh run download 48814916119 --name yampdf-certification-v1-1` and the matching GitHub run-attempt jobs accepts all three genuine successful records from the existing artifact, whose top level lacks sourceRun.
- `bun run typecheck` and `bun run validate` exit zero.
