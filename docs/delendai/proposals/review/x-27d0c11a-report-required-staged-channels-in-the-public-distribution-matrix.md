---
id: x-27d0c11a
title: "Report required staged channels in the public distribution matrix"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T09:46:54.423Z
---

# x-27d0c11a — Report required staged channels in the public distribution matrix

## goal

Expose RubyGems enrollment in exact release plans and prevent complete matrix reports while the tagged release still stages that required channel.

## why

A public matrix can currently pass every emitted lane and report complete while the release promotion gate still lists RubyGems as pending.

## non-goals

- Changing registry write authorization, package versions, or existing proof semantics for historical tags without a staged channel.

## slices

- global_gate: none

### S1 — Bind completeness and replay to the tagged bootstrap requirements
- **Status**: pending
- **Files**: `new:tools/scripts/package/public-distribution-bootstrap.service.ts`, `tools/scripts/package/public-distribution-matrix.script.ts`, `tools/scripts/package/public-distribution-matrix.spec.ts`, `tools/scripts/release/engine/alpha-distribution-gate.service.ts`, `tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts`, `tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Share the existing RubyGems bootstrap requirement. Derive matrix applicability from the exact tagged catalog and preserve lane-by-lane results and historical report replay when no staged channel applied.
- acceptance:
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts` with a tagged staged Ruby channel, forged complete reports, and legacy tags."
  - "Run `bun run typecheck` and `bun run validate`."
- criterion-evidence: 1 pass tools/scripts/package/public-distribution-matrix.spec.ts,tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts @0fe1aae
- shipped-in: `40a5b2d8db6d`
- ledger: {"activeMs":56738,"agent":"gpt-6.2-sol","at":"2026-12-28T09:52:33.738Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-27d0c11a-S1/report-required-staged-channels-in-the-public","wallMs":56738}

## acceptance

- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts` with a tagged staged Ruby channel, forged complete reports, and legacy tags.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T09:47:00.700Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-27d0c11a-all/work"}
