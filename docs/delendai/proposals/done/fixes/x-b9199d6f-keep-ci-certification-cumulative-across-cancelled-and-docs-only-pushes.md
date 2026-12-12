---
id: x-b9199d6f
title: "Keep CI certification cumulative across cancelled and docs-only pushes"
kind: fix
status: done
type: proposal
track: ci
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T20:56:26.889Z
shipped-in:
  - "789622c56a42c8b3c3a57a31d9c6074e3f443d2f"
  - "86a68afa226835b4caef7a30c7fdc39421f72b3e"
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
- **Status**: done
- **Files**: `new:tools/scripts/ci/certification.service.ts`, `new:tools/scripts/ci/certification.spec.ts`
- **Gate**: e2e
- **Decisions**: Use one pure certification model with an append-only per-surface record keyed by source SHA and successful job result. Resolve the base as the nearest ancestor whose required surface entries are complete; classify the full selected diff from that SHA through the candidate HEAD. Missing, malformed, unrelated, cancelled or failed evidence is not inherited. A candidate may advance a surface only when every selected job for that surface succeeded for the exact candidate content; the aggregate record stores the candidate SHA, surface, source run, covered commits and required job names. Synthetic fixtures live beside the model and contain explicit Git DAGs plus workflow-result sequences; production code never infers success from prose or mere job presence.
- acceptance:
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` exits 0 and proves a functional commit selected then cancelled followed by a docs-only commit still selects and requires the original functional surface through the new candidate SHA."
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` exits 0 and proves a successful selected core run advances only the core surface while a failed preview run leaves that preview surface at its older certified SHA."
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` exits 0 and proves missing, malformed, non-ancestor and cancelled records fail closed, while a synthetic docs-only descendant inherits only complete successful evidence."
  - "`bunx tsc --noEmit` exits 0."
- shipped-in: `09ffe2bb3fbc`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 789622c56a42, validate exit 0 and tests 23/23 claimed, no recorded run cited; acceptance 4/4: (1) At exact current same-file delivery 789622c5, `a docs-only descendant retains a cancelled functional selection` passes; it asserts the core surface remains sel… (2) At 789622c5, `advances only surfaces with exact-candidate successful jobs` passes: core advances at candidate SHA, Preview failure retains the older baseline, … (3) At 789622c5, certification-spec.log reports 23 pass, 0 fail, 114 expectations; it includes missing/cancelled/failed/skipped/malformed/non-ancestor/incomplete r… (4) At exact 789622c5 with its frozen lockfile packages installed offline, `bun x tsc --noEmit` exited 0 with no diagnostics. See command-status.txt and typecheck.… — Independent review at DelendAI-required current slice anchor 789622c56a42c8b3c3a57a31d9c6074e3f443d2f (the later same-file S2 redelivery). Exact locked dependencies installed offline. At this anchor: certification spec 23/23 and 114 expectations; bun x tsc --noEmit exit 0; workflow audit exit 0 including both cumulative ancestry scenarios and toolbox negative check; bun run validate exit 0. Evidence logs: .cache/yampdf/checkpoints/audit-2026-12-12/review-swarm/ci/x-b9199d6f-exact-789622/. Scheduler x-df403600 is a separate timing change and not conflated with cumulative selection; current audit after it still passes both ancestry scenarios. S2/S3 remain pending and are not approved here.

### S2 — Retain certification records and refuse incomplete cumulative green runs
- **Status**: done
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
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-independent-reviewer
- review-log: approved by mai-code-2-independent-reviewer — verified at 789622c56a42, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 7/7: (1) The workflow audit passed and the PR workflow cumulative certification inputs, selected-surface coverage and exact-SHA retention were exercised. (2) The CI workflow audit reported cancelled-functional-then-docs pass. (3) The CI workflow audit reported complete-functional-then-docs pass. (4) The workflow audit negative scenario for missing-record produced the named conservative-selection diagnostic. (5) The workflow audit passed and proved preview-suite build-before-test ordering. (6) The workflow audit negative mutation was executed and named preview-suite plus the missing toolbox build readiness requirement. (7) bun run validate passed in G5. — Independent review verified the cumulative CI workflow scenarios and validate pass in G5.
- review-attribution: gpt-6.2-sol from commit 789622c56a42 names refs/heads/wip/implement/gpt-6.2-sol/x-b9199d6f-S2/preview-toolbox-and-certification (789622c56a42c8b3c3a57a31d9c6074e3f443d2f), opened by mai-code-2-independent-reviewer

### S3 — Document the cumulative branch-certification contract
- **Status**: done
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
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 86a68afa2268, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 3/3: (1) exit 0 in the review worktree; docs/planning/06-quality-ci.md lines 15-33 name the retained ancestor SHA per suite, the cumulative diff including merged ancest… (2) CI WORKFLOWS AUDIT PASS, exit 0 (3) exit 0 (0 errors) after bun install in this worktree — All three criteria verified in the claim worktree: validate PASS with the cumulative certification contract documented (retained SHA, cumulative rule, cancelled refusal, conservative fallback), workflow audit green, typecheck clean. Documentation-only slice: the validate run is the recorded check (tests-passing=1 represents the single validate gate run)
- review-attribution: gpt-6.2-sol from commit 86a68afa2268 names refs/heads/wip/implement/gpt-6.2-sol/x-b9199d6f-S3/certification-quality-contract (86a68afa226835b4caef7a30c7fdc39421f72b3e), opened by gpt-5.6-luna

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

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T20:56:30.791Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/x-b9199d6f-all/cumulative-ci-certification"}
