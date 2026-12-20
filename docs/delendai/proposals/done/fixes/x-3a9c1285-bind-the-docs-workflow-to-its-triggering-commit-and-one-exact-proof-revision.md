---
id: x-3a9c1285
title: "Bind the Docs workflow to its triggering commit and one exact proof revision"
kind: fix
status: done
type: proposal
track: docs
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T06:24:36.909Z
shipped-in:
  - "ffb7e798149586ea3b60fc07f89ccadb2a2f90fe"
---

# x-3a9c1285 — Bind the Docs workflow to its triggering commit and one exact proof revision

## goal

Build the Docs snapshot and verify its offline Playground from the exact eligible triggering revision instead of the default branch tip.

## why

Retired x-e2ca3adb at 77cea966dfe7b1800621625f06c3a6a9ba84f3ae identified the checkout gap. On develop df41288d90d1f6883ab6bd083149841037f719db, .github/workflows/docs.yml:30-33 runs actions/checkout with no ref, and .github/actions/build-docs/action.yml verifies the Playground with $GITHUB_SHA and sets DOCS_PLAYGROUND_REVISION from github.sha. GitHub documents workflow_run GITHUB_SHA as the default-branch last commit (https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_run); .github/workflows/benchmarks.yml already selects workflow_run.head_sha. Changing only checkout now would leave two stale revision consumers. The existing Docs certification composite action has no explicit revision input.

## non-goals

- Do not expand workflow triggers, repository admission rules or permissions; do not deploy Pages or alter snapshot selection and verified-artifact fallback policy.
- Do not dispatch a production or registry workflow.

## slices

- global_gate: none

### S1 — Bind the Docs workflow to its triggering commit and one exact proof revision
- **Status**: done
- **Files**: `.github/workflows/docs.yml`, `.github/actions/build-docs/action.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Use the same guarded workflow_run.head_sha/manual github.sha selection as the existing benchmark checkout. Pass that exact selected SHA as a revision input to the shared build-docs action, defaulting to github.sha for its existing PR caller. Verify checked-out HEAD equals the revision before building, and use that one input for offline Playground verification and DOCS_PLAYGROUND_REVISION in the static build. Preserve the existing same-repository and eligible-branch guard, persist-credentials:false, all action steps, read-only permissions and artifact retention. Update the existing workflow audit to require checkout and both proof consumers to derive from the same revision, the explicit HEAD check, and unchanged PR behavior.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun test tools/scripts/ci/certification.spec.ts tools/scripts/docs/playground-output.spec.ts --bail`, and `bun run validate`. Static audit must reject a workflow_run checkout using the default branch SHA, a different proof/build SHA and omission of the HEAD verification. Preserve all existing revision mismatch assertions and both composite action callers."
  - "On the next normal authorized Docs run, `gh run view <run-id> --log` must show the exact admitted trigger SHA, matching checked-out HEAD and exact Playground proof/static artifact revision. No live dispatch or publication is required to implement the correction."
- ledger: {"activeMs":115252,"agent":"gpt-6.2-sol","at":"2026-12-20T06:30:49.252Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3a9c1285-S1/bind-the-docs-workflow-to-its-triggering-commit","wallMs":115252}
- shipped-in: `ffb7e7981495`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at ffb7e7981495, validate exit 0 and tests 83/83 claimed, no recorded run cited; acceptance 2/2: (1) Independent exact-source run: workflow audit PASS; 83 tests pass, 0 fail, 331 assertions; validate PASS; typecheck exits 0. Existing negative coverage rejects … (2) No dispatch performed per criterion. Static implementation independently verified: workflow_run uses head_sha, checkout ref and composite revision both use DOC… — Independent Luna review of exact three-file docs revision ffb7e798149586ea3b60fc07f89ccadb2a2f90fe on canonical product ad507461e180b535a4690176e65866349ddf687b. No dispatch or deployment.

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts`, `bun test tools/scripts/ci/certification.spec.ts tools/scripts/docs/playground-output.spec.ts --bail`, and `bun run validate`. Static audit must reject a workflow_run checkout using the default branch SHA, a different proof/build SHA and omission of the HEAD verification. Preserve all existing revision mismatch assertions and both composite action callers.
- On the next normal authorized Docs run, `gh run view <run-id> --log` must show the exact admitted trigger SHA, matching checked-out HEAD and exact Playground proof/static artifact revision. No live dispatch or publication is required to implement the correction.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T06:24:52.263Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-3a9c1285-all/work"}
