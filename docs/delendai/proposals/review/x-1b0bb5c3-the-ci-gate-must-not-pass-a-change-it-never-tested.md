---
id: x-1b0bb5c3
title: "The CI gate must not pass a change it never tested"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T04:35:40.499Z
last-transition-id: 00665bfe-68d2-4c4c-b6df-67837708330f
last-correlation-id: 00665bfe-68d2-4c4c-b6df-67837708330f
last-transition-from: in-progress
last-transition-at: 2026-12-05T04:39:00.831Z
shipped-in:
  - "ba8bd239e6f4a16307c4db524a8d53b62996480b"
---

# x-1b0bb5c3 — The CI gate must not pass a change it never tested

## goal

A change to the core must RUN the core suite in CI: the changed surface must be detected on a push, and a selected job that was skipped must FAIL the gate, not pass it.

## why

An independent audit read the recent GitHub Actions runs and found that the heavy suites were SKIPPED on the commits that changed the core, the bindings and the preview, while the run was reported as passing. Two rules in the workflow explain it. First, the changed-surface detector compares against its default base — the repository's default branch — and the default branch IS the integration branch here, so a push to it compared the branch with itself, saw an empty diff and classified the change as "no surface changed": no core suite, no bindings suite, no preview suite. Second, the aggregator that always runs for branch protection accepted a `skipped` result from every heavy job, so the skips were read as passes. A green CI over an untested core change is worse than no CI: it is a claim of evidence that does not exist.

## non-goals

- No change to the tiered design: a docs-only PR still runs only the cheap gate
- No new CI provider, no new runner, no new container image
- No change to the engine pin, the contract or the public API
- No registry publication and no owner-gated step

## slices

- global_gate: none

### S1 — The CI gate must not pass a change it never tested
- **Status**: done
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: lint
- **Decisions**: The changed surface is detected against WHAT THIS RUN CHANGES: the pull request's base SHA, or the commit before the push. The filter's default base is the repository's default branch, and the default branch IS the integration branch here — so a push to it compared the branch with itself, saw an empty diff, and every heavy job was skipped. The aggregator then ACCEPTED the skips, so the run was green over a core change that was never compiled or tested. The two rules are independent and both are needed: the surface must be detected correctly, and a job the surface selected must have RUN and PASSED — a skip over a selected surface is a hole in the gate, not a pass. The aggregator reads the same outputs the jobs are selected by, so the rule it enforces is the rule the selection uses; there is no second description of what must run. The audit script asserts both rules statically, so the gate cannot be weakened without failing the gate that runs on every PR.
- acceptance:
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit proves the changed surface is detected on a PUSH as well as on a pull request: the filter names the base it compares against (the PR's base SHA or the commit before the push), so a push to the default branch does not compare the branch with itself"
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit proves the aggregator REQUIRES a selected job to have succeeded: a job the surface selected but that was SKIPPED fails the gate, and only a job the surface did not select may be skipped"
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit proves the aggregator requires the surface detection itself to have SUCCEEDED, so a detector that failed cannot silently pass the whole run"
  - "`bun run validate` exits 0 (the workflow YAML is still valid and the whole gate is green)"
- shipped-in: `4483fc742221`
- ledger: {"activeMs":16130,"agent":"qwen-4-max","at":"2026-12-05T12:32:32.130Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-1b0bb5c3-S1-G2/aggregator-proof","wallMs":16130}
- ledger: {"activeMs":22694,"agent":"qwen-4-max","at":"2026-12-05T04:39:00.694Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-1b0bb5c3-S1/ci-gate","wallMs":22694}
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: deepseek-v4.1-flash
- review-log: requested_changes by gpt-6-luna — Acceptance gap in tools/scripts/ci/workflows.script.ts: the selected-job check only tests for the text required() and that the old success|skipped pattern is absent; it does not assert that required() is called or that it rejects a selected job with result skipped. Reproduce by changing required() in .github/workflows/pr.yml to a no-op (or leaving it unused) while retaining the same selected-surface conditionals, then run bun tools/scripts/ci/workflows.script.ts: it still exits 0 although a selected skipped suite can pass the aggregator. To approve, the audit must fail when the selected-job enforcement is removed or changed to accept skipped, and pass only when selected jobs require success while unselected jobs may skip.
- review-log: approved by deepseek-v4.1-flash — verified at ba8bd239e6f4, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 4/4: (1) Ran `bun tools/scripts/ci/workflows.script.ts` at ba8bd2 (exit 0); pr.yml sets base: ${{ github.event.pull_request.base.sha || github.event.before }} (line 44)… (2) Ran the gate (exit 0); the audit extracts the ci job's shell block and executes it: CORE_RESULT=skipped and CORE_RESULT=cancelled each make it exit non-zero, a… (3) Ran the gate (exit 0); the executed aggregator exits non-zero for CHANGES_RESULT=failure. In a /tmp mirror, weakening the CHANGES_RESULT guard makes the audit … (4) Ran `bun run validate` from the worktree root: exit 0, 'validate: PASS' with 33 ok checks (workflow structure valid, whole gate green). — Verified ba8bd2 (code delivery 4483fc; only proposal status/ledger bookkeeping differs) in the review worktree. Gate `bun tools/scripts/ci/workflows.script.ts` exit 0 (20 ok checks) and `bun run validate` exit 0 (33 ok checks, PASS). The audit now EXECUTES the aggregator's own shell block, closing the prior gpt-6-luna gap: required() as a no-op, accepting skipped when selected, a weakened detector check, and a removed base declaration each make the audit exit 1 in reproducible /tmp mirrors. Non-goals hold: docs-only PRs still skip heavy jobs, no new provider/runner/image, engine pin/contract/API untouched, no registry publication. Diff is scoped to .github/workflows/pr.yml and tools/scripts/ci/workflows.script.ts.

## acceptance

- `bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit proves the changed surface is detected on a PUSH as well as on a pull request: the filter names the base it compares against (the PR's base SHA or the commit before the push), so a push to the default branch does not compare the branch with itself
- `bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit proves the aggregator REQUIRES a selected job to have succeeded: a job the surface selected but that was SKIPPED fails the gate, and only a job the surface did not select may be skipped
- `bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit proves the aggregator requires the surface detection itself to have SUCCEEDED, so a detector that failed cannot silently pass the whole run
- `bun run validate` exits 0 (the workflow YAML is still valid and the whole gate is green)
