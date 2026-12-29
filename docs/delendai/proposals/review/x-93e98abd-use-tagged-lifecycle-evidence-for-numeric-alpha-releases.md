---
id: x-93e98abd
title: "Use tagged lifecycle evidence for numeric alpha releases"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T20:07:04.263Z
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
- **Status**: review
- **Files**: `tools/scripts/release/engine/record-alpha-distribution.script.ts`, `tools/scripts/release/engine/alpha-distribution-gate.service.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`, `tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts`
- **Gate**: type
- **Decisions**: Use exact tagged policy lifecycle when available; retain version-derived behavior for historical records without tagged policy.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts` passes and proves numeric alpha releases are admitted from tagged policy."
  - "`bun run typecheck` passes."
  - "`bun run validate` passes."
- shipped-in: `e39a3085d51d`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts` passes and proves numeric alpha releases are admitted from tagged policy.
- `bun run typecheck` passes.
- `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":227719,"agent":"gpt-6-luna","at":"2026-12-29T20:07:27.623Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-93e98abd-all-G2/numeric-evidence","wallMs":1601719}
