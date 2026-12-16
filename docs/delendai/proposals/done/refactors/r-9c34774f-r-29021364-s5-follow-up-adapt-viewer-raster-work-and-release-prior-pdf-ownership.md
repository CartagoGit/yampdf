---
id: r-9c34774f
title: "r-29021364 S5 follow-up: Adapt viewer raster work and release prior PDF ownership"
kind: refactor
status: done
type: proposal
track: preview
date: 2026-12-11
follows: r-29021364 S5
shipped-in:
  - "5cdadff45b61"
---

# r-9c34774f — r-29021364 S5 follow-up: Adapt viewer raster work and release prior PDF ownership

## goal

Deliver r-29021364 S5, which was added while r-29021364 was in review:

- `bun test apps/preview/tests/reader.spec.ts --bail` proves verified immutable digest reuse, alternate active and idle raster limits, truthful scale and conservative fallback when device memory is unavailable.: S5 was added while r-29021364 was in review
- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern '2000-page viewer mounts the full scroll model' --bail` preserves at most nine live canvases and truthful page count.: S5 was added while r-29021364 was in review
- `YAMPDF_PREVIEW_LONG_RUN=1 bun test apps/preview/tests/performance.spec.ts --test-name-pattern '100 real publications release prior viewer resources and preserve the current PDF' --bail` proves unique committed identity and current PDF validity through 100 publications and reports measured heap, canvas, DOM and URL lifetime evidence. Cache cleanup is verified separately through owned load/release behavior. The evidence records its observation boundaries.: S5 was added while r-29021364 was in review
- `bun run typecheck` and `bun run validate` exit zero.: S5 was added while r-29021364 was in review

## why

A proposal in review never returns to work: r-29021364 S5 is delegated here (follow-up), so the rest of r-29021364 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening r-29021364: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Adapt viewer raster work and release prior PDF ownership
- **Status**: done
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/devtools-browser.helper.ts`, `apps/preview/tests/performance.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/reader.spec.ts`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/reader.spec.ts --bail` proves verified immutable digest reuse, alternate active and idle raster limits, truthful scale and conservative fallback when device memory is unavailable. — proven by apps/preview/tests/performance.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/reader.spec.ts"
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern '2000-page viewer mounts the full scroll model' --bail` preserves at most nine live canvases and truthful page count. — proven by apps/preview/tests/performance.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/reader.spec.ts"
  - "`YAMPDF_PREVIEW_LONG_RUN=1 bun test apps/preview/tests/performance.spec.ts --test-name-pattern '100 real publications release prior viewer resources and preserve the current PDF' --bail` proves unique committed identity and current PDF validity through 100 publications and reports measured heap, canvas, DOM and URL lifetime evidence. Cache cleanup is verified separately through owned load/release behavior. The evidence records its observation boundaries. — proven by apps/preview/tests/performance.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/reader.spec.ts"
  - "`bun run typecheck` and `bun run validate` exit zero. — proven by apps/preview/tests/performance.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/reader.spec.ts"
  - "`bun test apps/preview/tests/browser.spec.ts -t 'late unhashed draft' --bail` holds an actual older PDF digest, verifies and paints a later publication, releases the older digest, and confirms the active publication and the canvas remain unchanged."
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @b1580f0
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @b1580f0
- criterion-evidence: 3 fail apps/preview/tests/performance.spec.ts @b1580f0
- criterion-evidence: 4 fail apps/preview/tests/performance.spec.ts @b1580f0
- criterion-evidence: 5 fail apps/preview/tests/browser.spec.ts @b1580f0
- ledger: {"activeMs":74158,"agent":"gpt-6.2-sol","at":"2026-12-11T18:53:24.158Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/r-9c34774f-S1/adapt-raster-and-release-pdf-ownership","wallMs":74158}
- shipped-in: `5cdadff45b61`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- follow-up: r-e770078c
- criterion-evidence: 1 fail apps/preview/tests/reader.spec.ts @b1580f0
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @b1580f0
- criterion-evidence: 3 fail apps/preview/tests/performance.spec.ts @b1580f0
- criterion-evidence: 4 fail apps/preview/tests/performance.spec.ts @b1580f0
- criterion-evidence: 5 fail apps/preview/tests/browser.spec.ts @b1580f0
- review-log: requested_changes by gpt-5.6-luna — The delivered merge 63489a8e shipped green; today's failure is a regression from the later unrelated commit baeecebc. Remaining reader/performance criteria were not run because this suite bails first; unmet: `bun test apps/preview/tests/reader.spec.ts --bail` proves verified immutable digest reuse, alternate active and idle raster limits, truthful scale and conservative fallback when device memory is unavailable. => fails at today's develop head: 'zoom and render state retain preserved PDF bytes and explicit revision gates' expects 'this.pdf = prepared.pdf.slice(0)' (the defensive byte copy this delivered slice introduced in 5cdadff4), but the later unrelated commit baeecebc ('mount a bounded PDF page window', 2026-12-12 15:10) replaced it with 'this.pdf = prepared.pdf;' at pdf-viewer.controller.ts line 307, so a later load can mutate the preserved bytes; reconcile the bounded window model with the ownership invariant (restore the copy or justify and update the assertion), then resubmit
- review-attribution: gpt-6.2-sol from commit 63489a8ed383 names refs/heads/wip/implement/gpt-6.2-sol/r-9c34774f-S1/adapt-raster-and-release-pdf-ownership (63489a8ed383011c594338dbce0d5bf970b025ae), opened by gpt-5.6-luna

## acceptance

- `bun test apps/preview/tests/reader.spec.ts --bail` proves verified immutable digest reuse, alternate active and idle raster limits, truthful scale and conservative fallback when device memory is unavailable.
- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern '2000-page viewer mounts the full scroll model' --bail` preserves at most nine live canvases and truthful page count.
- `YAMPDF_PREVIEW_LONG_RUN=1 bun test apps/preview/tests/performance.spec.ts --test-name-pattern '100 real publications release prior viewer resources and preserve the current PDF' --bail` proves unique committed identity and current PDF validity through 100 publications and reports measured heap, canvas, DOM and URL lifetime evidence. Cache cleanup is verified separately through owned load/release behavior. The evidence records its observation boundaries.
- `bun run typecheck` and `bun run validate` exit zero.
- `bun test apps/preview/tests/reader.spec.ts --bail` proves verified immutable digest reuse, alternate active and idle raster limits, truthful scale and conservative fallback when device memory is unavailable. — proven by apps/preview/tests/performance.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/reader.spec.ts
- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern '2000-page viewer mounts the full scroll model' --bail` preserves at most nine live canvases and truthful page count. — proven by apps/preview/tests/performance.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/reader.spec.ts
- `YAMPDF_PREVIEW_LONG_RUN=1 bun test apps/preview/tests/performance.spec.ts --test-name-pattern '100 real publications release prior viewer resources and preserve the current PDF' --bail` proves unique committed identity and current PDF validity through 100 publications and reports measured heap, canvas, DOM and URL lifetime evidence. Cache cleanup is verified separately through owned load/release behavior. The evidence records its observation boundaries. — proven by apps/preview/tests/performance.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/reader.spec.ts
- `bun run typecheck` and `bun run validate` exit zero. — proven by apps/preview/tests/performance.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/reader.spec.ts
- `bun test apps/preview/tests/browser.spec.ts -t 'late unhashed draft' --bail` holds an actual older PDF digest, verifies and paints a later publication, releases the older digest, and confirms the active publication and the canvas remain unchanged.
