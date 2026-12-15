---
id: x-b2cdf319
title: "Retain CI evidence for independently validated surfaces"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T18:00:35.264Z
shipped-in:
  - "e082bc7847cd"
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
- **Status**: done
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
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at e082bc7847cd, validate exit 0 and tests 56/56 claimed, no recorded run cited; acceptance 4/4: (1) 56 passed 0 failed across tools/scripts/ci (252 expects) exit 0, in the review worktree AFTER merging origin/develop (so against e082bc7847cd's tree) (2) exit 0 including 'skipped-mcp cannot advance the MCP surface or certify the candidate' (3) downloaded the real artifact; queried the real attempt-1 jobs (gate/changes/core-suite/preview-suite/bindings-tier1/ci all success at head c18abbbd); ran reusa… (4) typecheck exit 0; validate PASS exit 0, same tree — All four criteria verified in the review worktree against the re-delivery e082bc7847cd (my origin/develop merge included it before the runs): the CI suite proves eligible reuse survives failed siblings and mismatched evidence fails closed, the workflow audit fails incomplete certification, and the REAL downloaded artifact 48814916119 (legacy, no top-level sourceRun) has all three genuine surface records accepted offline against the real attempt-1 jobs with exact SHA/attempt matching
- review-attribution: gpt-6.2-sol from commit e082bc7847cd names refs/heads/wip/implement/gpt-6.2-sol/x-b2cdf319-S1-G2/retain-ci-evidence-for-independently-validated (e082bc7847cdb32d5a39778b90e9e938d391f98d), opened by gpt-5.6-luna

## acceptance

- `bun test tools/scripts/ci/ --bail` proves failed siblings do not prevent eligible reuse and missing artifact, unsuccessful gates, SHA, attempt and job mismatch all fail closed.
- `bun tools/scripts/ci/workflows.script.ts` proves incomplete certification still fails and archives installable evidence only after the successful validation gate.
- Offline verification using `gh run download 48814916119 --name yampdf-certification-v1-1` and the matching GitHub run-attempt jobs accepts all three genuine successful records from the existing artifact, whose top level lacks sourceRun.
- `bun run typecheck` and `bun run validate` exit zero.
