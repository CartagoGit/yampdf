---
id: c-c571ded6
title: "Prepare the next numeric application release with event driven delivery"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T21:24:51.909Z
shipped-in:
  - "58e38895d9b1761ec0e3e1a7304f680ea944589f"
---

# c-c571ded6 — Prepare the next numeric application release with event driven delivery

## goal

Release the updated user interfaces with their own independent versions.

## why

The dashboard, preview, downloads and benchmark updates need a certified release source for Pages.

## non-goals

- No SDK version change or new lifecycle milestone.

## slices

- global_gate: none

### S1 — Generate the application release metadata from the certified integration
- **Status**: done
- **Files**: `CHANGELOG.md`, `package.json`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use the Release Engine for all application and project versions. Preserve public receipts and alpha lifecycle.
- acceptance:
  - "Run `bun run validate` and verify the release plan includes only the four updated applications."
- shipped-in: `e7b5d1915b9d`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 58e38895d9b1, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate passed; the 0.61.0 plan changes only preview, benchmarks, downloads, and docs to their listed next versions. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: Four app-only compatibility deltas, exact component and project tags, local validate PASS, GitHub gate 52622486808 succeeded

## acceptance

- Run `bun run validate` and verify the release plan includes only the four updated applications.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":180052,"agent":"gpt-6.3-astra","at":"2026-12-29T21:25:01.052Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-c571ded6-all/prepare-app-release","wallMs":850000}
