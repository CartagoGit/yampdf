---
id: c-d5f4a09f
title: "Prepare the compact merge and Downloads patch"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T05:34:13.964Z
shipped-in:
  - "c23ec92441f916edf0d1369e2c4bda447663ac89"
---

# c-d5f4a09f — Prepare the compact merge and Downloads patch

## goal

Prepare the next numeric alpha patch with version deltas only for changed components and their adopting dependents.

## why

Ship shared font resource dictionaries, compact mobile download observations and current released Pages ledger selection.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Generate and verify component changelogs, manifests and compatibility ledger
- **Status**: done
- **DependsOn**: [x-66b7ac15, x-014ffdb1, x-c32dd560]
- **Files**: `CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `57ff20f3d9b4`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at c23ec92441f9, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Alpha 0.64.1 produced 8 changes, validate PASS, and retry produced zero changes. Hosted run 52688111289 passed gate and the source, merge, release tag chain wa… — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer21-evidence-c-d5f4a09f.json and peer21-result.log, verified GitHub gate 52688111289

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":101000,"agent":"gpt-6.3-astra","at":"2026-12-30T05:34:21.355Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-d5f4a09f-all/prepare-compact-merge","wallMs":101000}
