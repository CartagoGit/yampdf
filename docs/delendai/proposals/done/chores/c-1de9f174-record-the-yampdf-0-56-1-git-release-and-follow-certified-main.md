---
id: c-1de9f174
title: "Record the YamPdf 0.56.1 Git release and follow certified main"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T00:56:41.491Z
shipped-in:
  - "030d6d989292"
---

# c-1de9f174 — Record the YamPdf 0.56.1 Git release and follow certified main

## goal

Rehydrate develop with the exact main promotion and record the independently versioned Git release without asserting registry availability.

## why

PR 104 promoted the exact checked pre-alpha candidate, advancing Preview to 0.10.7 and carrying the corrected release workflows. The shared develop ledger must follow the exact certified main merge without changing package versions or claiming any new registry result.

## non-goals

- Recording new public receipts without exact package and ordinary consumer evidence, deploying Pages, or changing the release lifecycle.

## slices

- global_gate: none

### S1 — Record the exact Git release and preserve public receipts
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.56.1.md`
- **Gate**: type
- **Decisions**: Join only the exact certified main in the owned unit. Let the Release Engine record project and all carried annotated component tags. Preserve the existing published versions and receipt ledger.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.56.1 --revision=415e27343607bf58e6efa74acb9cde2f2e426c29` twice, compare the ledger bytes and verify all prior publication receipts are unchanged."
  - "Run `gh release view v0.56.1`, `bun run validate` and `git diff --check`. Confirm exact main ancestry and the independent component version mapping."
- shipped-in: `030d6d989292`
- ledger: {"activeMs":216564,"agent":"gpt-6.2-sol","at":"2026-12-29T00:59:17.564Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-1de9f174-S1/record-the-yampdf-0-56-1-git-release-and-follow","wallMs":216564}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at 030d6d989292, validate exit 0 and tests 418/418 claimed, no recorded run cited; acceptance 2/2: (1) Exact v0.56.1 recorder replayed twice from historical ffdaef189 checkout; both SHA-256 values 5da763f1 equal shipped 030d6d989292 ledger bytes; prior publicati… (2) gh release view v0.56.1 succeeds and annotated tag peels to 415e2734; bun run validate, typecheck and git diff --check passed in complete review unit; release … — Exact historical ledger and public Git release verified; no publication.
- review-attribution: gpt-6.2-sol from merge: land refs/heads/wip/implement/gpt-6.2-sol/c-1de9f174-S1/record-the-yampdf-0-56-1-git-release-and-follow on develop (refs/heads/wip/implement/gpt-6.2-sol/c-1de9f174-S1/record-the-yampdf-0-56-1-git-release-and-follow) (030d6d98929222bfed558e11e1db3400d3abfd4b), opened by gpt-6-sol

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --tag=v0.56.1 --revision=415e27343607bf58e6efa74acb9cde2f2e426c29` twice, compare the ledger bytes and verify all prior publication receipts are unchanged.
- Run `gh release view v0.56.1`, `bun run validate` and `git diff --check`. Confirm exact main ancestry and the independent component version mapping.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T00:56:49.307Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-1de9f174-all-G19/record-prealpha-0561-git-release"}
