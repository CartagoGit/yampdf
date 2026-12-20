---
id: t-4ca55fe0
title: "Verify the displayed PDF raster after deep jumps in the large Preview"
kind: test
status: done
type: proposal
track: preview
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T06:22:34.995Z
shipped-in:
  - "b31e4538eb979b8a9990559f39066967803a3be8"
---

# t-4ca55fe0 — Verify the displayed PDF raster after deep jumps in the large Preview

## goal

Make the 400,000-page browser test prove that the rendered content matches the source sheet after virtualized navigation.

## why

The existing test confirms that a canvas mounts for three page numbers, but a stale or blank raster can satisfy this check. Sequential identical repetition of a two-sheet source gives a precise visual oracle for odd and even pages, including jumps around page 200,000.

## non-goals

- Change the PDF renderer, output limits, virtual viewer production code or publication behavior.

## slices

- global_gate: none

### S1 — Check both source-sheet raster markers before and after deep jumps
- **Status**: done
- **Files**: `apps/preview/tests/performance.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the real 400,000-page file-backed case. Print two visually distinct deterministic markers, sample a stable interior point after paint, verify both parities at the start and at deep jumps, and keep the existing download digests, Range budgets and restored session assertions. Sample the bounded live canvas count at each jump.
- acceptance:
  - "Run `bun test apps/preview/tests/performance.spec.ts --test-name-pattern "400000-page file-backed preview" --bail` with the pinned browser and worker. Retain the odd/even raster observations for pages 1, 200000, 200001 and 400000, the nine-canvas maximum and the exact Open/Download digest assertions."
  - "Run `bun run typecheck` and `bun run validate` and confirm only the declared test file changed."
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @83faf8e
- ledger: {"activeMs":525260,"agent":"gpt-6-luna","at":"2026-12-16T06:36:54.260Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/t-4ca55fe0-S1/verify-the-displayed-pdf-raster-after-deep-jumps","wallMs":525260}
- shipped-in: `2cc710084928`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @83faf8e
- review-log: approved by gpt-5.6-luna — verified at b31e4538eb97, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Independent run with official v0.34.1 Linux glibc worker passed 1/1 and 49 expectations: RGBA markers matched all five specified pages, peak canvases were 7, a… (2) Typecheck and validate passed; scoped source diff is only apps/preview/tests/performance.spec.ts. — Genuine independent Luna review of exact canonical delivery b31e4538eb979b8a9990559f39066967803a3be8. Used official worker, pinned Chromium and retained activation record; no release publication.

## acceptance

- Run `bun test apps/preview/tests/performance.spec.ts --test-name-pattern "400000-page file-backed preview" --bail` with the pinned browser and worker. Retain the odd/even raster observations for pages 1, 200000, 200001 and 400000, the nine-canvas maximum and the exact Open/Download digest assertions.
- Run `bun run typecheck` and `bun run validate` and confirm only the declared test file changed.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T06:22:41.379Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/t-4ca55fe0-all/work"}
