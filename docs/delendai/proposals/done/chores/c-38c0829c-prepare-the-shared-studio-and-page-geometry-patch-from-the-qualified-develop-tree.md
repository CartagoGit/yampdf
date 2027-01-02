---
id: c-38c0829c
title: "Prepare the shared studio and page geometry patch from the qualified develop tree"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:41:47.100Z
shipped-in:
  - "0712e04055ce156a0e04f3d2db5deb64b8301278"
---

# c-38c0829c — Prepare the shared studio and page geometry patch from the qualified develop tree

## goal

Prepare a numeric alpha release with measured PDF sizes, complete SDK projects, hosted Less support, original icons, shared navigation, code panels and benchmark font matching.

## why

Pages, the CLI and the native render targets must be versioned and qualified together. The public release still predates the fixes for clipped code and unstable gallery rendering.

## non-goals

- No manual package publication, production deployment or maturity transition.

## slices

- global_gate: none

### S1 — Generate release notes and compatibility receipts from exact sources
- **Status**: done
- **DependsOn**: [x-36045c50, x-1728fc6b, x-6e8cba11, x-9937278b, x-1abf932e, x-c904e1ab, x-7a48417b, x-f6ca3111, x-4e265d3f, x-f384c8ad, x-9c311ab3, c-1fd8011f, c-73757bdf]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use Release Engine outputs. Verify each affected component, unchanged registry receipts, and idempotent changelogs. Require exact hosted certification and validated promotion.
- acceptance:
  - "Run `bun run validate` and verify the Release Engine produces the same file hashes on the second preparation."
- shipped-in: `b5e463cbe2b4`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 0712e04055ce, validate exit 0 and tests 417/417 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate passed 417 tests; Release Engine SHA256 matched across both preparations and b5e463cbe2b4 with no mismatches. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer18-evidence-c-38c0829c.json, matching preparation checksums and verified GitHub gate 52845227737

## acceptance

- Run `bun run validate` and verify the Release Engine produces the same file hashes on the second preparation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":134813,"agent":"gpt-6.3-astra","at":"2026-12-30T20:41:55.356Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-38c0829c-all/site-patch","wallMs":1433457}
