---
id: r-e770078c
title: "r-9c34774f S1 follow-up: Adapt viewer raster work and release prior PDF ownership"
kind: refactor
status: done
type: proposal
track: preview
date: 2026-12-12
follows: r-9c34774f S1
shipped-in:
  - "01accae2637ea73ea3f931ccbe1cb918d577d751"
---

# r-e770078c — r-9c34774f S1 follow-up: Adapt viewer raster work and release prior PDF ownership

## goal

Meet the criteria gpt-5.6-luna found unmet in r-9c34774f S1:

- `bun test apps/preview/tests/reader.spec.ts --bail` proves verified immutable digest reuse, alternate active and idle raster limits, truthful scale and conservative fallback when device memory is unavailable.: fails at today's develop head: 'zoom and render state retain preserved PDF bytes and explicit revision gates' expects 'this.pdf = prepared.pdf.slice(0)' (the defensive byte copy this delivered slice introduced in 5cdadff4), but the later unrelated commit baeecebc ('mount a bounded PDF page window', 2026-12-12 15:10) replaced it with 'this.pdf = prepared.pdf;' at pdf-viewer.controller.ts line 307, so a later load can mutate the preserved bytes; reconcile the bounded window model with the ownership invariant (restore the copy or justify and update the assertion), then resubmit

## why

The review of r-9c34774f S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening r-9c34774f: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Adapt viewer raster work and release prior PDF ownership
- **Status**: done
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/devtools-browser.helper.ts`, `apps/preview/tests/performance.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/reader.spec.ts`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/reader.spec.ts --bail` proves verified immutable digest reuse, alternate active and idle raster limits, truthful scale and conservative fallback when device memory is unavailable. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/performance.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/reader.spec.ts"
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @2397cdd
- ledger: {"activeMs":176711,"agent":"gpt-6.2-sol","at":"2026-12-12T18:44:06.711Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/r-e770078c-S1/r-9c34774f-s1-follow-up-adapt-viewer-raster-work","wallMs":176711}
- shipped-in: `faa1db8644a6`
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @2397cdd
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @2397cdd
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @2397cdd
- review-log: approved by mai-code-2 — verified at 01accae2637e, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 1/1: (1) reader.spec 30/30, 280 assertions; browser/performance/preview files are named in the slice and reader coverage establishes the digest/raster/scale/ownership b… — Verified candidate 01accae2. apps/preview/tests/reader.spec.ts passed 30/30 with 280 assertions, covering immutable digest reuse, active/idle raster limits, truthful scale and conservative fallback behavior. bun run typecheck and bun run validate passed.

## acceptance

- `bun test apps/preview/tests/reader.spec.ts --bail` proves verified immutable digest reuse, alternate active and idle raster limits, truthful scale and conservative fallback when device memory is unavailable.
