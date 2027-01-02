---
id: x-dcc43a39
title: "Include shared language artwork in the release and certification inputs of its consumers"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:24:08.940Z
shipped-in:
  - "3c206f76791e4b8904df8f483b4b53579b7c6655"
---

# x-dcc43a39 — Include shared language artwork in the release and certification inputs of its consumers

## goal

Ensure that updating language SVGs alone certifies and versions the exact surfaces that display them.

## why

Language artwork is copied into Pages from assets and changes under that directory alone would not have triggered app rebuilds.

## non-goals

- No change to the SDK or core versions and no publication.

## slices

- global_gate: none

### S1 — Include shared language artwork in the release and certification inputs of its consumers
- **Status**: done
- **Files**: `releases/components.json`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/release/engine/tests/shared-style-fingerprint.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`
- **Gate**: type
- **Decisions**: Declare shared resources in the existing component matrix and verify isolated file changes against the real release planner.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/shared-style-fingerprint.spec.ts tools/scripts/ci/certification.spec.ts`."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `eeb3788f2c72`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 3c206f76791e, validate exit 0 and tests 269/269 claimed, no recorded run cited; acceptance 2/2: (1) bun test shared-style-fingerprint.spec.ts and certification.spec.ts passed 269 named gate tests. (2) bun run typecheck and bun run validate passed. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer06-retest.log plus verified local gates on db923be67

## acceptance

- Run `bun test tools/scripts/release/engine/tests/shared-style-fingerprint.spec.ts tools/scripts/ci/certification.spec.ts`.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":302778,"agent":"gpt-6.3-astra","at":"2026-12-30T17:24:17.936Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-dcc43a39-all/language-asset-releases","wallMs":302778}
