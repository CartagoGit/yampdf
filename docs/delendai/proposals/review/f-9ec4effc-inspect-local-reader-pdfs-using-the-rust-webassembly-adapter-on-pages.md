---
id: f-9ec4effc
title: "Inspect local reader PDFs using the Rust WebAssembly adapter on Pages"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T11:29:00.239Z
---

# f-9ec4effc — Inspect local reader PDFs using the Rust WebAssembly adapter on Pages

## goal

Expose the shared Rust page count in the browser reader without sending documents to a server.

## why

The published editor and reader do not yet exercise the existing pure inspection adapter.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Ship an isolated local page count worker with the Docs reader
- **Status**: review
- **DependsOn**: [f-f8b169e5, x-1885165a]
- **Files**: `apps/docs/src/client/reader.ui.ts`, `apps/docs/src/components/reader.component.tsx`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/reader.spec.ts`, `apps/docs/src/styles/_reader.scss`, `new:apps/preview/src/browser/inspect.worker.ts`, `.github/actions/build-docs/action.yml`
- **Gate**: type
- **Decisions**: Compile the locked adapter in Pages CI, inspect in a disposable worker and preserve reading if inspection is unavailable.
- acceptance:
  - "Run `bun test apps/docs/tests/reader.spec.ts` against the real compiled adapter and verify local-only requests and reader cleanup."
- shipped-in: `53a99c2b785e`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/reader.spec.ts` against the real compiled adapter and verify local-only requests and reader cleanup.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":308968,"agent":"gpt-6.3-astra","at":"2026-12-30T11:29:10.241Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-9ec4effc-all/browser-inspection","wallMs":308968}
