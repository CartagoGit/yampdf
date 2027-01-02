---
id: c-73757bdf
title: "Prepare the numeric native supervisor and comparison studio release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T00:15:24.209Z
shipped-in:
  - "aac4fc938d9a31e272221de71871d7670c3082c3"
---

# c-73757bdf — Prepare the numeric native supervisor and comparison studio release

## goal

Generate the next numeric alpha release from the integrated runtime, discovery and application changes.

## why

Node and Deno supervision, benchmark history, the shared render corpus and SDK channel discovery require independent versioned distribution.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Generate and verify component changelogs, manifests and compatibility ledger
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `0bac8f7696b8`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at aac4fc938d9a, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) validate passed; the 0.63.0 second preparation has zero changes and correct alpha version 0.63.0. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer21-evidence-c-73757bdf.json and peer21-result.log, verified GitHub gate 52647670083

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":145000,"agent":"gpt-6.3-astra","at":"2026-12-30T00:15:32.293Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-73757bdf-all/prepare-native-and-studio-release","wallMs":145000}
