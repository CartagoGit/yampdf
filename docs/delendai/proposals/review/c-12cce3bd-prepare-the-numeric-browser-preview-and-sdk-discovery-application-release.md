---
id: c-12cce3bd
title: "Prepare the numeric browser Preview and SDK discovery application release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:58:06.332Z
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
- **Status**: review
- **DependsOn**: [c-c571ded6]
- **Files**: `CHANGELOG.md`, `package.json`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use the Release Engine for all application and project versions. Preserve public receipts and alpha lifecycle.
- acceptance:
  - "Run `bun run validate` and verify the release plan includes only the four updated applications."
- shipped-in: `a3be2a6c603c`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and verify the release plan includes only the four updated applications.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":116388,"agent":"gpt-6.3-astra","at":"2026-12-29T22:58:17.254Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-12cce3bd-all/prepare-browser-release","wallMs":1058134}
