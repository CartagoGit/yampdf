---
id: x-70075f7c
title: "x-f683995c S4 follow-up: Reproduce the latest five failures and restore the complete integrated preview suite"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-14
follows: x-f683995c S4
shipped-in:
  - "101c914a4080"
---

# x-70075f7c — x-f683995c S4 follow-up: Reproduce the latest five failures and restore the complete integrated preview suite

## goal

Meet the criteria mai-code-2-flash found unmet in x-f683995c S4:

- `bun test apps/preview/tests/browser.spec.ts apps/preview/tests/design.spec.ts --bail` exits 0 and checks only browser profiles owned by the test file. The synthetic lingering profile is detected and another file's profile is ignored.: Ran the exact command in G47: exit 1 — design.spec bailed at test 21 "1280px template/data studio is operable and preserves real measurements" with "Browser scenario timed out while polling result" after 93.3s (20 tests passed before it; bun executed design.spec first so browser.spec never ran). Scenario-deadline miss at loadavg 27.6 with one concurrent suite active
- `bun test apps/preview/tests/*.spec.ts --bail --timeout 60000` exits 0 for the complete preview suite.: Ran the exact command: exit 1 — 117 pass across 14 files then design.spec bailed at "native HTML/CSS Preview publishes the visible PDF" (evaluate timeout at devtools-browser.helper.ts:87 via design.spec:271, 15.9s) with one concurrent suite active at loadavg ~27. The suite does not exit 0 on this machine in this claim
- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'zoom during final verification' --bail` proves a zoom action during commit verification cannot strand the final viewer and a same-revision draft cannot replace the verified publication.: Ran the exact command: exit 1 — the single matched test "zoom during final verification preserves the verified publication" timed out after 52.0s at browser.spec:1703 with two concurrent suites active at command start; the same command passed 1/1 in 10.2s in unit G38 earlier today at loadavg 10-16, so the behavior exists but this run could not demonstrate it

## why

The review of x-f683995c S4 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-f683995c: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Reproduce the latest five failures and restore the complete integrated preview suite
- **Status**: done
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/performance.spec.ts`, `apps/preview/tests/reader.spec.ts`, `apps/preview/tests/repeat.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/hot-reload.spec.ts`, `apps/preview/templates/README.md`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts apps/preview/tests/design.spec.ts --bail` exits 0 and checks only browser profiles owned by the test file. The synthetic lingering profile is detected and another file's profile is ignored. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts, apps/preview/tests/reader.spec.ts, apps/preview/tests/repeat.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/hot-reload.spec.ts"
  - "`bun test apps/preview/tests/*.spec.ts --bail --timeout 60000` exits 0 for the complete preview suite. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts, apps/preview/tests/reader.spec.ts, apps/preview/tests/repeat.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/hot-reload.spec.ts"
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'zoom during final verification' --bail` proves a zoom action during commit verification cannot strand the final viewer and a same-revision draft cannot replace the verified publication. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/performance.spec.ts, apps/preview/tests/reader.spec.ts, apps/preview/tests/repeat.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/hot-reload.spec.ts"
- shipped-in: `101c914a4080`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 101c914a4080, validate exit 0 and tests 472/472 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in this review unit's worktree at the tree containing delivery 101c914a4080 (ancestor of HEAD and origin/develop): exit 0 with 57 pass,… (2) Ran exactly as declared: exit 0 with 414 pass, 0 fail — the complete integrated preview suite, all seven named spec files included, green on the first attempt … (3) Ran exactly as declared: exit 0 with 1 pass, 0 fail — "zoom during final verification preserves the verified publication" (a zoom action during commit verifica… — All three acceptance commands executed verbatim in the review worktree at the tree containing delivery 101c914a4080 (ancestor of HEAD and origin/develop), all green on their first attempt: zoom 1/1 + browser+design 57/57 + full suite 414/414 = 472 passing. The replay covers the five P0 regressions and the whole suite; no product behavior beyond the declared replay scope. (The unit worktree was pruned mid-review by another agent and re-entered; the gates were re-run from the re-entered unit before this verdict.)

## acceptance

- `bun test apps/preview/tests/browser.spec.ts apps/preview/tests/design.spec.ts --bail` exits 0 and checks only browser profiles owned by the test file. The synthetic lingering profile is detected and another file's profile is ignored.
- `bun test apps/preview/tests/*.spec.ts --bail --timeout 60000` exits 0 for the complete preview suite.
- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'zoom during final verification' --bail` proves a zoom action during commit verification cannot strand the final viewer and a same-revision draft cannot replace the verified publication.
