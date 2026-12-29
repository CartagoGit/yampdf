---
id: c-0bdb88d8
title: "Record the verified YamPdf 0.59.0 Git release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T15:53:30.333Z
---

# c-0bdb88d8 — Record the verified YamPdf 0.59.0 Git release

## goal

Reconcile develop from the exact published pre-alpha project tag and preserve the independent distribution evidence.

## why

Promotion 110 merged the qualified Composer repair at aaba3594a1d8ba5f5187caf7ea71dee9e147d13f. The annotated project, PHP, Composer and Downloads tags resolve to this commit. Reconcile their history and verify public installations without republishing.

## non-goals

- No additional registry writes, lifecycle transition or package version changes.

## slices

- global_gate: none

### S1 — Record and verify the exact tagged promotion
- **Status**: review
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.59.0.md`
- **Gate**: type
- **Decisions**: Include the exact main ancestry and recovered registry receipts. Use only canonical recorders, verify the reciprocal release links, publicly installed Composer package and protected RubyGems recovery. Record each receipt only after admission.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.59.0 --revision=aaba3594a1d8ba5f5187caf7ea71dee9e147d13f` twice, compare ledger bytes and confirm all prior distribution evidence is preserved."
  - "Verify `gh release view v0.59.0`, annotated component tags and exact public PHP and Ruby versions. Run `bun run validate` and `git diff --check`."
- shipped-in: `bdb311561b6c`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.59.0 --revision=aaba3594a1d8ba5f5187caf7ea71dee9e147d13f` twice, compare ledger bytes and confirm all prior distribution evidence is preserved.
- Verify `gh release view v0.59.0`, annotated component tags and exact public PHP and Ruby versions. Run `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1714000,"agent":"gpt-6.3-astra","at":"2026-12-29T15:53:42.184Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-0bdb88d8-all/reconcile-release-059","wallMs":1714000}
