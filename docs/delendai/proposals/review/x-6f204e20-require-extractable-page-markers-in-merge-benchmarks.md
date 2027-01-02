---
id: x-6f204e20
title: "Require extractable page markers in merge benchmarks"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T01:48:36.623Z
---

# x-6f204e20 — Require extractable page markers in merge benchmarks

## goal

Verify every page using Poppler alongside qpdf for all measured merge participants.

## why

A 12 point Helvetica label runs off the 100 point page. Stream markers survived even when Poppler extracted a truncated string.

## non-goals

- Do not rewrite historical measurements or time verification inside participant samples.

## slices

- global_gate: none

### S1 — Fit markers on all input pages and reject clipped or reordered extracted text
- **Status**: review
- **Files**: `tools/scripts/benchmark/benchmark.service.ts`, `tools/scripts/benchmark/run.script.ts`, `tools/scripts/benchmark/tests/runner.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the offline qpdf container and existing Poppler tools. Keep structural checks and text extraction evidence separate.
- acceptance:
  - "Run bun test tools/scripts/benchmark/tests/runner.spec.ts and validate. Reject missing, clipped and misplaced labels."
  - "Check real 64-page output with `qpdf --check` and `pdftotext -layout` in the project toolbox."
- shipped-in: `f9cf5de8ddf8`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run bun test tools/scripts/benchmark/tests/runner.spec.ts and validate. Reject missing, clipped and misplaced labels.
- Check real 64-page output with `qpdf --check` and `pdftotext -layout` in the project toolbox.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":335094,"agent":"gpt-6.3-astra","at":"2026-12-30T01:48:43.333Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-6f204e20-all/benchmark-page-text","wallMs":335094}
