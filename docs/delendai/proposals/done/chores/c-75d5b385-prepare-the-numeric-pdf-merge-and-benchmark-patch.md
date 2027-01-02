---
id: c-75d5b385
title: "Prepare the numeric PDF merge and benchmark patch"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T01:59:56.247Z
shipped-in:
  - "d07e3d5dcf1b0df6b9f1788f9042d09dd25e9031"
---

# c-75d5b385 — Prepare the numeric PDF merge and benchmark patch

## goal

Generate the next numeric alpha release from the integrated runtime, discovery and application changes.

## why

The standard font merge optimization and extraction checks need a certified release alongside the updated benchmark table.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Generate and verify component changelogs, manifests and compatibility ledger
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `f274e2ba669d`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at d07e3d5dcf1b, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) validate passed; the 0.63.1 second preparation has zero changes and correct alpha version 0.63.1. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer21-evidence-c-75d5b385.json and peer21-result.log, verified GitHub gate 52659514495

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":100267,"agent":"gpt-6.3-astra","at":"2026-12-30T02:00:02.234Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-75d5b385-all/prepare-merge-and-benchmark-patch","wallMs":100267}
