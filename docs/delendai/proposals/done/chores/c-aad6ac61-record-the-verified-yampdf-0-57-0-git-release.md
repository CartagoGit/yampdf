---
id: c-aad6ac61
title: "Record the verified YamPdf 0.57.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T02:08:03.658Z
shipped-in:
  - "bd693568742e"
---

# c-aad6ac61 — Record the verified YamPdf 0.57.0 Git release

## goal

Reconcile develop from the exact published pre-alpha project tag and preserve the independent distribution evidence.

## why

The project-only promotion carries the verified npm recovery workflow and release speed improvements. Published component versions and their registry receipts remain independently tracked.

## non-goals

- Dispatching a registry workflow or modifying any existing tag, SDK version or public receipt.

## slices

- global_gate: none

### S1 — Record the exact tagged promotion in the release ledger
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.57.0.md`
- **Gate**: type
- **Decisions**: Bring in exact certified main ancestry in the owned unit and use the Release Engine recorder. Evidence must distinguish the published project release from npm recovery readiness.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.57.0 --revision=fa4a82ff7648fbe58e5991791f83bb508590ab20` twice, compare the ledger bytes and confirm all prior public receipts are unchanged."
  - "Run `gh release view v0.57.0`, `bun run validate` and `git diff --check`. Confirm exact main ancestry and the independent component version mapping."
- shipped-in: `bd693568742e`
- ledger: {"activeMs":316634,"agent":"gpt-6.2-sol","at":"2026-12-29T02:12:27.634Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-aad6ac61-S1/record-the-verified-yampdf-0-57-0-git-release","wallMs":316634}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at bd693568742e, validate exit 0 and tests 34/34 claimed, no recorded run cited; acceptance 2/2: (1) Retained reconcile-record and reconcile-record-idempotent logs show both runs; reconcile-ledger-after.json SHA-256 2906066d matches delivered bd693568742e:rele… (2) gh release view v0.57.0 succeeds and annotated tag peels to fa4a82ff; evidence index maps independent component versions; bun run validate, typecheck, git diff… — Independent review used complete current unit plus retained original recorder output and exact delivered ledger bytes; no registry write.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.57.0 --revision=fa4a82ff7648fbe58e5991791f83bb508590ab20` twice, compare the ledger bytes and confirm all prior public receipts are unchanged.
- Run `gh release view v0.57.0`, `bun run validate` and `git diff --check`. Confirm exact main ancestry and the independent component version mapping.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T02:08:11.495Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-aad6ac61-all/record-prealpha-release-0570"}
