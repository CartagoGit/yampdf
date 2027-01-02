---
id: x-c3be8dad
title: "Resolve numeric npm channels from exact release policy and preserve the preferred public default"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T20:04:17.626Z
shipped-in:
  - "ebbd676114a2c4a43d7e830ae921ba385bf1c2fd"
---

# x-c3be8dad — Resolve numeric npm channels from exact release policy and preserve the preferred public default

## goal

Publish and record numeric SDK versions in the alpha and beta channels and keep latest on the highest eligible lifecycle.

## why

A numeric alpha project and TypeScript SDK would be classified as prealpha from the version string even when the exact tagged policy says alpha.

## non-goals

- No change to the trusted publisher, workflow permissions or previously published versions.

## slices

- global_gate: none

### S1 — Bind numeric npm publication and recording to the tagged lifecycle
- **Status**: done
- **Files**: `tools/scripts/package/npm-release.script.ts`, `tools/scripts/package/npm-release.spec.ts`, `tools/scripts/release/engine/record-npm.script.ts`, `tools/scripts/release/engine/tests/record-npm.spec.ts`
- **Gate**: type
- **Decisions**: Use exact tagged policy for live channel choice and explicit receipt channels for numeric zero-major releases. Preserve legacy suffix validation and the lifecycle ceiling.
- acceptance:
  - "Run `bun test tools/scripts/package/npm-release.spec.ts tools/scripts/release/engine/tests/record-npm.spec.ts` with numeric milestones and historical versions."
- shipped-in: `9dcb84d68d3b`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ebbd676114a2, validate exit 0 and tests 269/269 claimed, no recorded run cited; acceptance 1/1: (1) 269-test gate passed, including numeric alpha/beta and historical npm channel/recovery cases. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer06-retest.log plus verified local gates on db923be67

## acceptance

- Run `bun test tools/scripts/package/npm-release.spec.ts tools/scripts/release/engine/tests/record-npm.spec.ts` with numeric milestones and historical versions.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":295561,"agent":"gpt-6.3-astra","at":"2026-12-29T20:04:32.047Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-c3be8dad-all/numeric-npm","wallMs":295561}
