---
id: x-454ed53a
title: "Require public distribution evidence before production"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T08:39:36.088Z
---

# x-454ed53a — Require public distribution evidence before production

## goal

Enforce exact beta distribution admission before opening or tagging the first production release.

## why

The release policy requires public acceptance before production, but only alpha currently has a live distribution gate.

## non-goals

- Changing the release stage, publishing an artifact, or requiring historical beta proof again after production.

## slices

- global_gate: none

### S1 — Gate initial production promotion and tagging
- **Status**: pending
- **Files**: `tools/scripts/release/engine/alpha-distribution-gate.service.ts`, `tools/scripts/release/engine/alpha-distribution-check.script.ts`, `tools/scripts/release/engine/record-alpha-distribution.script.ts`, `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`, `tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `docs/versioning.md`
- **Gate**: none
- **Decisions**: Reuse the current evidence and replay rules. Keep independent ledger slots for alpha admission and production admission.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests` to cover exact evidence, alpha and production, and rejected promotion and tagging."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `865678d2982e`
- ledger: {"activeMs":159432,"agent":"gpt-6.2-sol","at":"2026-12-28T08:46:03.432Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-454ed53a-S1/require-public-distribution-evidence-before","wallMs":159432}

## acceptance

- Run `bun test tools/scripts/release/engine/tests` to cover exact evidence, alpha and production, and rejected promotion and tagging.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T08:39:42.917Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-454ed53a-all/work"}
