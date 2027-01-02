---
id: c-12cce3bd
title: "Prepare the numeric browser Preview and SDK discovery application release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:58:06.332Z
shipped-in:
  - "c043829d3f651b5acae368c1bd0a136a75a61e0a"
---

# c-12cce3bd — Prepare the numeric browser Preview and SDK discovery application release

## goal

Release the updated user interfaces with their own independent versions.

## why

The browser editor, SDK installation guides, language filters and shared footer need a certified Pages release.

## non-goals

- No SDK version change or new lifecycle milestone.

## slices

- global_gate: none

### S1 — Generate the application release metadata from the certified integration
- **Status**: done
- **DependsOn**: [c-c571ded6]
- **Files**: `CHANGELOG.md`, `package.json`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use the Release Engine for all application and project versions. Preserve public receipts and alpha lifecycle.
- acceptance:
  - "Run `bun run validate` and verify the release plan includes only the four updated applications."
- shipped-in: `a3be2a6c603c`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at c043829d3f65, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate passed; the 0.62.0 plan changes only preview, benchmarks, downloads, and docs to their listed next versions. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: Four app-only compatibility deltas, exact component and project tags, local validate PASS, GitHub gate 52635173725 succeeded

## acceptance

- Run `bun run validate` and verify the release plan includes only the four updated applications.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":116388,"agent":"gpt-6.3-astra","at":"2026-12-29T22:58:17.254Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-12cce3bd-all/prepare-browser-release","wallMs":1058134}
