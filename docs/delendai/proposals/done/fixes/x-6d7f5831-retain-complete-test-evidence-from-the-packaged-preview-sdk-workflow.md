---
id: x-6d7f5831
title: "Retain complete test evidence from the packaged Preview SDK workflow"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T12:36:22.196Z
shipped-in:
  - "f1b8c8af841d193d02bd7d68f6e4ce9f2166d96b"
---

# x-6d7f5831 — Retain complete test evidence from the packaged Preview SDK workflow

## goal

Make the retained Preview SDK qualification artifact independently auditable without needing access to the runner log.

## why

YamPdf's read-only packaged Preview qualification 49268648374 passed 75 tests with zero failures and 1049 assertions, including installed TypeScript, Python and PHP proofs. The uploaded preview-sdk-test.log has only 14 lines of standard output and omits the Bun pass/fail/test-count stream. The workflow's tee currently captures only standard output. Reviewers cannot use the retained artifact alone to verify that selected SDK scenarios ran without skips.

## non-goals

- Change SDK installation, workflow permissions, release policy, or product runtime.
- Change the certificate, smoke-selection or acceptance criteria.

## slices

- global_gate: none

### S1 — Capture stdout, stderr and the Bun JUnit summary
- **Status**: done
- **Files**: `.github/workflows/preview-sdk-proof.yml`
- **Gate**: type
- **Decisions**: Keep the pinned Bun test invocation and release receipts. Write the Bun JUnit report and capture both console streams in the existing log, upload both via the same read-only artifact, and preserve the original pipeline failure with the workflow Bash shell's pipefail.
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication refuses' --bail --reporter=junit --reporter-outfile=/tmp/yampdf-preview-sdk-junit.xml` emits the selected case in the report and includes pass/fail lines when both streams are captured."
  - "`bun run validate` passes, and a controlled failing Bun fixture piped through the same Bash tee pattern retains the failing status and log."
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @0b5f77d
- ledger: {"activeMs":330616,"agent":"gpt-6-luna","at":"2026-12-14T12:43:10.616Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-6d7f5831-S1/retain-complete-test-evidence-from-the-packaged","wallMs":330616}
- shipped-in: `44e6011f851b`
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @0b5f77d
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @0b5f77d
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @0b5f77d
- review-log: approved by mai-code-2 — verified at f1b8c8af841d, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) `bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication refuses' --bail --reporter=junit --reporter-outfile=/tmp/yampdf-prev… (2) `bun run validate` passes, and a controlled failing Bun fixture piped through the same Bash tee pattern retains the failing status and log. Evidence: preview-s… — Approved S1 against exact delivering merge f1b8c8af841d193d02bd7d68f6e4ce9f2166d96b. Workflow diff adds Bun JUnit output, captures both console streams, uploads both logs, and relies on GitHub Actions Bash pipefail to preserve test failure. Read-only hosted replay 49289137981 is in progress at the exact head; no heavy test was rerun.

## acceptance

- `bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication refuses' --bail --reporter=junit --reporter-outfile=/tmp/yampdf-preview-sdk-junit.xml` emits the selected case in the report and includes pass/fail lines when both streams are captured.
- `bun run validate` passes, and a controlled failing Bun fixture piped through the same Bash tee pattern retains the failing status and log.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T12:36:28.031Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-6d7f5831-all-G2/work"}
