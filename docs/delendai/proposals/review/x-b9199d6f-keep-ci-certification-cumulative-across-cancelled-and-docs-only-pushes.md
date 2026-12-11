---
id: x-b9199d6f
title: "Keep CI certification cumulative across cancelled and docs-only pushes"
kind: fix
status: review
type: proposal
track: ci
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T20:56:26.889Z
---

# x-b9199d6f — Keep CI certification cumulative across cancelled and docs-only pushes

## goal

Make every green PR/push certification for an effective tree prove that all currently selected functional surfaces have passed at the current SHA or accumulated continuously from the last fully certified SHA. A docs-only follow-up or a cancelled predecessor must not erase untested functional work, and synthetic Git/workflow fixtures must prove the retained certification rule.

## why

The current workflow classifies only github.event.before..HEAD and the current run's jobs. With cancel-in-progress enabled, a newer docs-only push can cancel the functional run that selected the work and then report green because its own heavy jobs are skipped. No retained per-surface certification SHA exists, so a green current run can describe only the current diff rather than the cumulative untested path from the last fully certified tree.

## why this design

- Certification is an invariant about an effective Git tree and selected surface, not a property of the newest workflow run. The retained base must therefore be a SHA that is both complete for that surface and an ancestor of the candidate.
- A pure model is the easiest place to prove cancelled, skipped, failed, unrelated and malformed record handling. The workflow adapter then consumes the same model instead of duplicating history semantics in YAML.
- Conservative fallback is intentional: absent certification history reruns the selected functional surface. It costs work, but it never converts missing evidence into green.

## architecture

| Layer | Responsibility |
|---|---|
| Certification model | Purely classifies the Git range from each retained surface SHA, validates the required job names and returns a machine-readable selected/covered result. |
| Workflow record | Stores the candidate SHA, certified surfaces, source run, covered commits and required successful jobs. Records are immutable; a failed or cancelled run never writes one. |
| PR workflow | Loads complete ancestor records, runs the cumulative changed-surface selection, executes selected jobs and delegates the final advancement decision to the aggregate. |
| Synthetic fixtures | Model explicit commit DAGs, changed paths and job-result sequences so cancelled-then-docs, failure inheritance and missing-record fallback are deterministic. |
| Quality docs | Describe the exact-tree and cumulative-evidence meaning of green without changing release or proposal-review semantics. |

## non-goals

- Do not replace tiered changed-surface selection with an unconditional full suite on every docs-only push.
- Do not mutate proposal, release, publish or package behavior from this CI correction.
- Do not claim that a branch-protection setting, a skipped job or a workflow timestamp certifies functional work; only recorded successful job evidence can advance certification.
- Do not change product APIs or implement preview behavior in this proposal.

## slices

- global_gate: e2e

### S1 — Define cumulative surface certification and synthetic history fixtures
- **Status**: review
- **Files**: `new:tools/scripts/ci/certification.service.ts`, `new:tools/scripts/ci/certification.spec.ts`
- **Gate**: e2e
- **Decisions**: Use one pure certification model with an append-only per-surface record keyed by source SHA and successful job result. Resolve the base as the nearest ancestor whose required surface entries are complete; classify the full selected diff from that SHA through the candidate HEAD. Missing, malformed, unrelated, cancelled or failed evidence is not inherited. A candidate may advance a surface only when every selected job for that surface succeeded for the exact candidate content; the aggregate record stores the candidate SHA, surface, source run, covered commits and required job names. Synthetic fixtures live beside the model and contain explicit Git DAGs plus workflow-result sequences; production code never infers success from prose or mere job presence.
- acceptance:
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` exits 0 and proves a functional commit selected then cancelled followed by a docs-only commit still selects and requires the original functional surface through the new candidate SHA."
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` exits 0 and proves a successful selected core run advances only the core surface while a failed preview run leaves that preview surface at its older certified SHA."
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` exits 0 and proves missing, malformed, non-ancestor and cancelled records fail closed, while a synthetic docs-only descendant inherits only complete successful evidence."
  - "`bunx tsc --noEmit` exits 0."
- review-state: in_review
- review-implementer: mai-code-2
- shipped-in: `09ffe2bb3fbc`

### S2 — Retain certification records and refuse incomplete cumulative green runs
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `new:tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: e2e
- **Decisions**: The workflow loads the latest complete certification record per surface before classifying the effective diff, includes all commits from the retained SHA through HEAD, and writes a new append-only record only after the same-run aggregate confirms every selected surface succeeded. Cancellation remains legal, but cancellation cannot advance or erase certification. A retained record may be unavailable only when the workflow reruns the complete selected set; missing record access therefore produces conservative selection, never a green shortcut. The workflow audit uses synthetic job/workflow fixtures and negative mutations to prove selected, cancelled and skipped jobs remain distinguishable. Runtime readiness is part of that same workflow contract: the one `yampdf-toolbox` image is built in `preview-suite` before any preview test command that can execute server projections, including the existing `bun test apps/preview/tests/` suite. The audit proves both step order and a negative mutation that removes the build step; that mutation must fail and name `preview-suite` so a fresh runner cannot report an apparently green preview suite without the required server-projection runtime.
- acceptance:
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and reports cumulative certification inputs, selected-surface coverage and exact-SHA retention for `.github/workflows/pr.yml`."
  - "`bun tools/scripts/ci/workflows.script.ts` Scenario cancelled-functional-then-docs exits 0 and proves the docs-only HEAD refuses green until the earlier functional diff's selected jobs have passed for the effective tree."
  - "`bun tools/scripts/ci/workflows.script.ts` Scenario complete-functional-then-docs exits 0 and proves the docs-only HEAD may reuse only an ancestor-complete certification for the unchanged selected surface and records its own SHA as cumulative evidence."
  - "`bun tools/scripts/ci/workflows.script.ts` Scenario missing-record exits 1 with a named conservative-selection diagnostic instead of accepting skipped functional jobs."
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and proves the `preview-suite` runs `bun run toolbox build` before any `bun test apps/preview/tests/` command that may execute server projections."
  - "`bun tools/scripts/ci/workflows.script.ts` exits 1 after a negative mutation removes that build step, and the diagnostic names `preview-suite` and the missing `bun run toolbox build` readiness requirement."
  - "`bun run validate` exits 0."
- ledger: {"activeMs":322330,"agent":"gpt-6.2-sol","at":"2026-12-10T22:17:55.330Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-b9199d6f-S2/preview-toolbox-and-certification","wallMs":322330}
- shipped-in: `789622c56a42`

### S3 — Document the cumulative branch-certification contract
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `docs/planning/06-quality-ci.md`, `docs/quality.md`
- **Gate**: type
- **Decisions**: Documentation defines a green candidate as exact-tree evidence plus cumulative inherited evidence, names the per-surface last fully certified SHA, records the append-only retention and conservative fallback rules, and distinguishes this certification record from proposal review evidence and release validation. It includes the synthetic cancelled-run scenario as the executable regression rationale, with no claim that docs-only pushes run every heavy suite.
- acceptance:
  - "`bun run validate` exits 0 and verifies the CI documentation names the retained per-surface SHA, cumulative diff rule, cancelled-run refusal and conservative missing-record behavior."
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 after the documentation update."
  - "`bunx tsc --noEmit` exits 0."
- ledger: {"activeMs":12524,"agent":"gpt-6.2-sol","at":"2026-12-10T22:37:36.524Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-b9199d6f-S3/certification-quality-contract","wallMs":1125524}
- shipped-in: `d3466baa2e58`

### S4 — Certify the local script runner through the existing binding job
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: The runner is a private consumer of the TypeScript SDK and shares the existing native binding test environment. Runner-only changes select the binding job without reopening Rust or Preview surfaces. Binding or core changes continue to exercise the runner against updated dependencies.
- acceptance:
  - "The runner-only scenario in `bun tools/scripts/ci/workflows.script.ts` selects bindings-tier1 and the binding job runs `bun test apps/yampdf/tests/ --timeout 60000` after provisioning the existing core and engine."
- review-state: delegated
- follow-up: x-09cc19bc

## dependency graph

```mermaid
graph LR
  S1["S1 certification model + fixtures"] --> S2["S2 workflow retention + aggregate"]
  S2 --> S3["S3 quality contract documentation"]
```

## risks

- **History retention loss:** a record may age out or become unavailable. The workflow reruns the complete selected set rather than accepting a gap as certified.
- **SHA ancestry mismatch:** force-push or unrelated records could make a prior SHA inapplicable. The model rejects non-ancestor evidence and computes a conservative new range.
- **Selection drift:** YAML job predicates and the TypeScript model could disagree. The workflow audit mutates each predicate and proves selected/cancelled/skipped distinctions against executable fixtures.
- **False efficiency pressure:** per-surface inheritance must not become an excuse to skip changed dependencies. S1 classifies every commit from the retained SHA through HEAD and S2 refuses incomplete required-job evidence.

## notes

- This P0 proposal owns CI certification only. Integrated preview restoration is separate so `.github/workflows/` and preview application files remain disjoint.
- The retained record is release-independent and does not replace `docs/delendai` proposal review, `shipped-in`, or release-engine evidence.
- The exact proof target is the current effective SHA; a docs-only commit can inherit a prior surface result only when that prior SHA is an ancestor and no untested selected change exists in the interval.

## acceptance

- `bun test tools/scripts/ci/certification.spec.ts --bail` exits 0 and proves a functional commit selected then cancelled followed by a docs-only commit still selects and requires the original functional surface through the new candidate SHA.
- `bun test tools/scripts/ci/certification.spec.ts --bail` exits 0 and proves a successful selected core run advances only the core surface while a failed preview run leaves that preview surface at its older certified SHA.
- `bun test tools/scripts/ci/certification.spec.ts --bail` exits 0 and proves missing, malformed, non-ancestor and cancelled records fail closed, while a synthetic docs-only descendant inherits only complete successful evidence.
- `bunx tsc --noEmit` exits 0.
- `bun tools/scripts/ci/workflows.script.ts` exits 0 and reports cumulative certification inputs, selected-surface coverage and exact-SHA retention for `.github/workflows/pr.yml`.
- `bun tools/scripts/ci/workflows.script.ts` Scenario cancelled-functional-then-docs exits 0 and proves the docs-only HEAD refuses green until the earlier functional diff's selected jobs have passed for the effective tree.
- `bun tools/scripts/ci/workflows.script.ts` Scenario complete-functional-then-docs exits 0 and proves the docs-only HEAD may reuse only an ancestor-complete certification for the unchanged selected surface and records its own SHA as cumulative evidence.
- `bun tools/scripts/ci/workflows.script.ts` Scenario missing-record exits 1 with a named conservative-selection diagnostic instead of accepting skipped functional jobs.
- `bun tools/scripts/ci/workflows.script.ts` exits 0 and proves the `preview-suite` runs `bun run toolbox build` before any `bun test apps/preview/tests/` command that may execute server projections.
- `bun tools/scripts/ci/workflows.script.ts` exits 1 after a negative mutation removes that build step, and the diagnostic names `preview-suite` and the missing `bun run toolbox build` readiness requirement.
- `bun run validate` exits 0.
- `bun run validate` exits 0 and verifies the CI documentation names the retained per-surface SHA, cumulative diff rule, cancelled-run refusal and conservative missing-record behavior.
- `bun tools/scripts/ci/workflows.script.ts` exits 0 after the documentation update.
- `bunx tsc --noEmit` exits 0.
- The runner-only scenario in `bun tools/scripts/ci/workflows.script.ts` selects bindings-tier1 and the binding job runs `bun test apps/yampdf/tests/ --timeout 60000` after provisioning the existing core and engine.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T20:56:30.791Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/x-b9199d6f-all/cumulative-ci-certification"}
