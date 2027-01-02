---
id: c-2811d9c7
title: "Prepare the certified release for cross-language merge benchmarks and native supervision"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T02:58:34.469Z
shipped-in:
  - "4c2e2d2269157bfce45b6d4c26ae5328817655e6"
---

# c-2811d9c7 — Prepare the certified release for cross-language merge benchmarks and native supervision

## goal

Publish consistent project and component changes through the Release Engine with independently versioned SDKs.

## why

A new verified merge suite, the core compression dependency update and cheaper native process supervision must reach the corresponding consumers together.

## non-goals

- Do not change lifecycle, hand-edit versions, deploy production or upload packages directly.

## slices

- global_gate: none

### S1 — Prepare and validate the numeric alpha release with the Release Engine
- **Status**: done
- **DependsOn**: [f-c7c9453f, v-fd20d74d, x-9afa7adf, c-b087d2f9, c-75d5b385]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Generate twice and compare bytes. Require the exact component plan and compatibility gate before submission.
- acceptance:
  - "Run `bun run release:plan --json` and verify zero blockers and the exact changed components."
  - "Run `bun run release:compatibility --check` and `bun run validate` after verifying a second preparation changes nothing."
- shipped-in: `826e2f5f7f19`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 4c2e2d226915, validate exit 0 and tests 418/418 claimed, no recorded run cited; acceptance 2/2: (1) Release plan passed with zero blockers and exact 8-component versions led by core, TypeScript and Python 0.19.8, 0.19.8 and 0.18.8. (2) Second preparation remained byte-identical; compatibility passed 14 components and hosted bun run validate passed 418 tests. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer16-evidence-c-2811d9c7.json, matching preparation checksums and verified GitHub gate 52892257102

## acceptance

- Run `bun run release:plan --json` and verify zero blockers and the exact changed components.
- Run `bun run release:compatibility --check` and `bun run validate` after verifying a second preparation changes nothing.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":115044,"agent":"gpt-6.3-astra","at":"2026-12-31T02:58:39.956Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-2811d9c7-all/merge-release","wallMs":115044}
