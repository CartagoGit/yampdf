---
id: x-c16676d6
title: "Measure real font weights in the shared render corpus"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T23:28:06.470Z
---

# x-c16676d6 — Measure real font weights in the shared render corpus

## goal

Supply the same real local bold face to both renderers and preserve the text and raster checks.

## why

In six local reproductions the regular-only fixture forced Chromium to synthesize bold text as Type 3 glyphs. The statement contained about 75 KB of glyph objects.

## non-goals

- No renderer override, benchmark history rewriting or unverified speed claim.

## slices

- global_gate: none

### S1 — Declare the matching local bold font and test render input identity
- **Status**: review
- **Files**: `fixtures/styles/fonts.css`, `libs/benchmark-contract/tests/workloads.spec.ts`, `tools/scripts/benchmark/README.md`
- **Gate**: type
- **Decisions**: Keep historical comparisons separate via the existing content digest. Explain the tradeoff and check all six local renders.
- acceptance:
  - "Run `bun run validate` and the benchmark contract tests. Verify selectable text, font metadata and single-page output on six real renders."
- shipped-in: `6754c6de1862`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and the benchmark contract tests. Verify selectable text, font metadata and single-page output on six real renders.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":443137,"agent":"gpt-6.3-astra","at":"2026-12-29T23:28:12.542Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-c16676d6-all/real-font-weights","wallMs":443137}
