---
id: x-f384c8ad
title: "Share actual fixture fonts and explicit line spacing across both render benchmarks"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T19:03:16.378Z
---

# x-f384c8ad — Share actual fixture fonts and explicit line spacing across both render benchmarks

## goal

Render identical benchmark CSS with the intended regular and bold typefaces and stable line spacing in Chromium and WeasyPrint.

## why

After isolating the label geometry defect reported by run 52815909500, an offline comparison with pinned WeasyPrint 70.0 embedded DejaVu Sans where Chromium embedded Liberation Sans. WeasyPrint parsed CSS without the font configuration passed to write_pdf. Both rendered 378 by 227 pixels, but their mean luma difference was 10.00 and 7.66 percent of pixels differed by more than 16. The original 5 and 5 percent limits rejected the pair.

## non-goals

- No tolerance, page size, content, comparator package, release or workflow changes. No publication or remote refresh.

## slices

- global_gate: none

### S1 — Version the render fixture and use one font configuration during each WeasyPrint call
- **Status**: review
- **Files**: `tools/scripts/benchmark/participant_helper.py`, `tools/scripts/benchmark/README.md`, `libs/benchmark-contract/workload.registry.ts`, `libs/benchmark-contract/corpus.service.ts`, `libs/benchmark-contract/tests/workloads.spec.ts`
- **Gate**: type
- **Decisions**: Use a common CSS line box and spacing grid for both renderers, register a distinct render fixture version and retain former identities for other operations. Exercise the original geometry, text and raster checks in the existing offline toolbox.
- acceptance:
  - "Run `bun test libs/benchmark-contract/tests/workloads.spec.ts` to verify versioned input identity and unchanged non-render workloads."
  - "Run `bun test tools/scripts/benchmark/tests/runner.spec.ts` and compare the seven paired single-page fixtures with the locked toolbox renderer and unchanged thresholds."
- shipped-in: `f91af9050c11`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test libs/benchmark-contract/tests/workloads.spec.ts` to verify versioned input identity and unchanged non-render workloads.
- Run `bun test tools/scripts/benchmark/tests/runner.spec.ts` and compare the seven paired single-page fixtures with the locked toolbox renderer and unchanged thresholds.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":517118,"agent":"gpt-6.3-astra","at":"2026-12-30T19:03:22.215Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-f384c8ad-all/bench-fonts","wallMs":5334118}
