---
id: x-5e35587a
title: "Exercise large output limits only after the initial render control is ready"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:51:12.250Z
---

# x-5e35587a — Exercise large output limits only after the initial render control is ready

## goal

Eliminate the startup race seen on hosted Preview tests when the document finishes loading before the template.

## why

A disabled render click cannot test either overflow or zero-count rejection in the 400000-page scenario.

## non-goals

- Keep all existing rejection and large output assertions.

## slices

- global_gate: none

### S1 — Observe an actionable render button before testing limit enforcement
- **Status**: review
- **DependsOn**: [x-8cd6ab31, x-f062e347, x-85ab747b]
- **Files**: `apps/preview/tests/performance.spec.ts`
- **Gate**: type
- **Decisions**: Wait for the render control only in the file-backed preview case. Retain separate early-startup coverage.
- acceptance:
  - "Run `bun test apps/preview/tests/performance.spec.ts -t '400000-page file-backed preview'` and verify the full output path."
  - "Run `bun run validate` successfully."
- shipped-in: `c326c1bd4231`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/performance.spec.ts -t '400000-page file-backed preview'` and verify the full output path.
- Run `bun run validate` successfully.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":131000,"agent":"gpt-6.3-astra","at":"2026-12-30T22:51:18.021Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-5e35587a-all/limits-ready","wallMs":131000}
