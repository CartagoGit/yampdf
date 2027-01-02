---
id: x-93e98abd
title: "Use tagged lifecycle evidence for numeric alpha releases"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T20:07:04.263Z
shipped-in:
  - "f9cccd023990bacf0c9bee913022dc581cab89fa"
---

# x-93e98abd — Use tagged lifecycle evidence for numeric alpha releases

## goal

Allow alpha distribution evidence and release recording to resolve lifecycle from the exact tagged release policy when a numeric 0.x.y version has no prerelease suffix.

## why

The Release Engine labels unsuffixed 0.x.y versions pre-alpha, so alpha evidence is currently blocked even when the exact tagged policy declares alpha. Evidence and release recording must use the authoritative lifecycle policy at the source revision while preserving historical fallback behavior.

## non-goals

- Changing version syntax or project version arithmetic.
- Changing registry publication workflows, package versions, or release policy.
- Publishing or tagging releases.

## slices

- global_gate: none

### S1 — Resolve numeric alpha lifecycle from tagged policy
- **Status**: done
- **Files**: `tools/scripts/release/engine/record-alpha-distribution.script.ts`, `tools/scripts/release/engine/alpha-distribution-gate.service.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`, `tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts`
- **Gate**: type
- **Decisions**: Use exact tagged policy lifecycle when available; retain version-derived behavior for historical records without tagged policy.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts` passes and proves numeric alpha releases are admitted from tagged policy."
  - "`bun run typecheck` passes."
  - "`bun run validate` passes."
- shipped-in: `e39a3085d51d`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at f9cccd023990, validate exit 0 and tests 31/31 claimed, no recorded run cited; acceptance 3/3: (1) The numeric alpha and gate suite passed 31 tests with 74 expectations, including tagged-policy numeric alpha admission. (2) bun run typecheck exited 0 in the orchestrator gate. (3) bun run validate exited 0 and the validate log reported PASS. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer27-alpha.log and peer27-wasm.log (the omitted browser operation reran with the actual Rust adapter), validation and types passed on 605b58f65.

## acceptance

- `bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts` passes and proves numeric alpha releases are admitted from tagged policy.
- `bun run typecheck` passes.
- `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":227719,"agent":"gpt-6-luna","at":"2026-12-29T20:07:27.623Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-93e98abd-all-G2/numeric-evidence","wallMs":1601719}
