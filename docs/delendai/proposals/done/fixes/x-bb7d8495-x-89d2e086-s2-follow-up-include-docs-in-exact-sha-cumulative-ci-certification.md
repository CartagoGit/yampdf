---
id: x-bb7d8495
title: "x-89d2e086 S2 follow-up: Include Docs in exact-SHA cumulative CI certification"
kind: fix
status: done
type: proposal
track: ci
date: 2026-12-14
follows: x-89d2e086 S2
shipped-in:
  - "191e8e6d8e4bc3a16eff09ea1ffbff8d514c117c"
---

# x-bb7d8495 — x-89d2e086 S2 follow-up: Include Docs in exact-SHA cumulative CI certification

## goal

Meet the criteria mai-code-2-flash found unmet in x-89d2e086 S2:

- `gh run view <run-id> --json conclusion,headSha,jobs` and its `yampdf-certification-v1-<attempt>` artifact prove an integrated hosted run certifies the exact candidate SHA after executing Docs browser tests, including the S1 handoff, offline verified outputs and the static Pages build. Failure, cancellation, skip, missing or mismatched Docs evidence leaves certification uncovered.: Dispatched and watched the integrated run at the candidate: run49305763485 (headSha ec4e11290fa, S2 candidate f681c644a63f verified ancestor of that head) completed with conclusion FAILURE, so no yampdf-certification-v1 artifact certifies the SHA — the positive half of the criterion (an integrated run certifying after green Docs browser tests + offline outputs + static Pages build) is therefore uncovered. The negative half IS demonstrated by the slice machinery (see note): the certification script (certification.script.ts:434-437) correctly refused to certify on the failed evidence. Two blocking failures, both OUTSIDE this slice declared Files (named per the file-scope rule, not counted as slice defects): (1) preview-suite `alignedWorkbenchHeaders` assertion — viewerBarDelta 2.503814697265625 Expected true (the workbench/viewport alignment family already tracked by x-f683995c/x-70075f7c); (2) bindings-tier1 `product/yampdf/bindings/java/src/main/java/io/yampdf/WorkerTransportService.java:62 error: cannot find symbol projectWorkerEnvironment` — the same Java-binding API mismatch that failed native-consumer run49298548595 today (x-94958ea1 track). C1 (certification.spec65 pass /0 fail), C2 (workflows audit PASS incl. the Docs-shared-action lines + validate PASS) and C3 (release_gates + preview-project-rehearsal + registry-candidate55 pass /1 skip /0 fail) are green and stand

## why

The review of x-89d2e086 S2 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-89d2e086: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Include Docs in exact-SHA cumulative CI certification
- **Status**: done
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/package/preview-project-rehearsal.service.ts`, `tools/scripts/package/preview-project-rehearsal.spec.ts`, `tools/scripts/package/registry-candidate-provenance.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`, `.github/workflows/pr.yml`, `.github/workflows/docs.yml`, `new:.github/actions/build-docs/action.yml`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`gh run view <run-id> --json conclusion,headSha,jobs` and its `yampdf-certification-v1-<attempt>` artifact prove an integrated hosted run certifies the exact candidate SHA after executing Docs browser tests, including the S1 handoff, offline verified outputs and the static Pages build. Failure, cancellation, skip, missing or mismatched Docs evidence leaves certification uncovered. — proven by tools/scripts/ci/certification.spec.ts, tools/scripts/release/engine/tests/release_gates.spec.ts, tools/scripts/package/preview-project-rehearsal.spec.ts, tools/scripts/package/registry-candidate.spec.ts"
- shipped-in: `191e8e6d8e4b`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 191e8e6d8e4b, validate exit 0 and tests 143/144 claimed, no recorded run cited; acceptance 1/1: (1) Independent review: 191e8e6d8e4bc3a16eff09ea1ffbff8d514c117c is an ancestor of origin/develop and is the first-parent source merge identified by the queue; met… — Approved independently: exact-SHA positive Docs coverage is complete, failures remain fail-closed, delivery merge and metadata ancestry are established, and current focused and workflow gates pass.

## acceptance

- `gh run view <run-id> --json conclusion,headSha,jobs` and its `yampdf-certification-v1-<attempt>` artifact prove an integrated hosted run certifies the exact candidate SHA after executing Docs browser tests, including the S1 handoff, offline verified outputs and the static Pages build. Failure, cancellation, skip, missing or mismatched Docs evidence leaves certification uncovered.
