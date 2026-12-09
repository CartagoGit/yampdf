---
id: r-29021364
title: "Decompose the preview and reuse immutable publication fingerprints"
kind: refactor
status: ready
type: proposal
track: preview
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T21:07:55.335Z
---

# r-29021364 — Decompose the preview and reuse immutable publication fingerprints

## goal

Extract apps/preview/src/client/app.ui.tsx into domain, application, infrastructure and feature services while preserving Preact and the UI; calculate immutable publication/document identity once at bytes ingress or commit; reuse it for viewer, repeat and merge cache identity; adapt raster budgets to device/view/interaction state; and prove long-session cleanup plus CDP stale-event rejection.

## why

The preview's composition root still owns state, template/data workflows, rendering, caching, Summary, viewer orchestration and async publication decisions. PDF.js cache identity already hashes bytes in the viewer, but that digest is computed again at viewer use rather than being calculated once at publication ingress/commit and shared with repeat/merge identity. Fixed raster ceilings do not react to device/view/interaction state, and browser tests correlate navigation by readiness and literals rather than CDP target/loader identity.

## non-goals

- Do not replace Preact, TypeScript, Bun.build or Sass, and do not change the visible design language or public UX as part of the decomposition.
- Do not duplicate f-4f76e795 evidence/fidelity behavior or the P0 preview publication/layout correction.
- Do not create a browser-native YamPdf SDK, remote browser service or mandatory resident process.
- Do not treat CDP as a product API or claim cross-browser automation support beyond the repository's Chromium evidence harness.
- Do not implement f-458c2f99 merge UI here; expose a neutral cache identity contract that merge consumes when it lands.

## slices

- global_gate: e2e

### S1 — Define the immutable publication model and calculate fingerprints once
- **Status**: pending
- **Files**: `new:apps/preview/src/domain/document-publication.model.ts`, `new:apps/preview/src/domain/document-fingerprint.service.ts`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/document-state.spec.ts`
- **Gate**: e2e
- **Decisions**: At the final bytes ingress/commit boundary, calculate one canonical SHA-256 document fingerprint and one source/job fingerprint, bind both to the publication ID and immutable session revision, and carry them with exact bytes, page metadata and generation data. Draft state keeps revision intent but cannot mutate a committed publication. The same immutable identity is opaque to UI copy and usable by viewer, repeat and future merge caches; consumers receive it rather than hashing bytes again. Fingerprint failure or mismatch aborts publication without replacing the prior snapshot. S1 depends on the P0 semantic publication IDs and remains compatible with f-4f76e795's final image-evidence publication.
- acceptance:
  - "`bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves PDF bytes and neutral source are fingerprinted exactly once per ingress/commit and the committed model is immutable."
  - "`bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves equal bytes/revision from an unrelated source fingerprint cannot reuse a publication cache entry, while identical committed bytes/source reuse the supplied fingerprint without rehashing."
  - "`bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves fingerprint mismatch, staging failure and stale commit preserve the prior PDF, Summary, repeat intent and generation metadata byte-for-byte."
  - "`bunx tsc --noEmit` exits 0."

### S2 — Extract the Preact app into application and feature services
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/projection-adapter.ui.ts`, `new:apps/preview/src/application/studio-controller.service.ts`, `new:apps/preview/src/application/preview-command.service.ts`, `new:apps/preview/src/features/templates/template-feature.service.ts`, `new:apps/preview/src/features/data/data-feature.service.ts`, `new:apps/preview/src/features/summary/summary-feature.service.ts`, `apps/preview/tests/editor.spec.ts`
- **Gate**: e2e
- **Decisions**: app.ui.tsx becomes a composition/bootstrap root with Preact component mounts, dependency wiring and event subscription. Domain state stays in model/service files with no DOM dependency; application services own commands and publication ordering; infrastructure adapters own fetch/storage/worker effects; feature services own template, data, projection and Summary workflows. There is no framework migration, no behavior rewrite and no second source-truth copy. Repeat/projection consumers read the S1 fingerprint identity, and the future merge feature receives the same identity contract without forcing a binary-merge implementation into this proposal.
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and all existing template, data, projection, Summary and editor behaviors remain unchanged through the extracted services."
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves app.ui.tsx contains composition/wiring only, no domain mutation or fetch-owned publication decision, while every feature service has one tested owner."
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves repeat/projection commands reuse the committed document/publication fingerprint and do not perform a second byte digest."
  - "`bunx tsc --noEmit` exits 0 and `bun run validate` exits 0."

### S3 — Use immutable identities for adaptive PDF raster budgets and cleanup
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/tests/reader.spec.ts`, `apps/preview/tests/performance.spec.ts`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: pdfview accepts the S1 identity instead of hashing every publication and keeps at most the existing bounded visible window/proxy cache. Per-page and aggregate raster pixels are selected from hard ceilings, viewport physical pixels, navigator.deviceMemory when available and interaction state; active zoom/drag states use the conservative budget and idle settling may improve raster quality without changing CSS scale. Every publication replacement aborts pending work, releases superseded page proxies/canvases and destroys the old PDF.js loading task. Long-session evidence records heap/canvas counts, cached proxies, retained PDF bytes and cleanup after repeated publication; it records measured values rather than promising a fixed universal memory ceiling.
- acceptance:
  - "`bun test apps/preview/tests/reader.spec.ts --bail` exits 0 and proves viewer cache reuse consumes the supplied immutable identity and performs no new SHA-256 over identical publication bytes."
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and proves low/high device-memory and idle/active interaction fixtures select deterministic pixel budgets without changing truthful CSS scale, page count or at-most-nine canvas ownership."
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and a 100-publication long session returns to bounded canvas/proxy/loading-task counts, with destroyed superseded PDF.js tasks and no retained stale PDF byte buffers beyond the current publication."
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and records peak/current heap, canvas count, proxy count and retained PDF bytes in a machine-specific evidence object without turning them into API promises."
  - "`bunx tsc --noEmit` exits 0."

### S4 — Correlate CDP targets and loader IDs and reject stale navigation events
- **Status**: pending
- **DependsOn**: [S3]
- **Files**: `new:apps/preview/tests/cdp-navigation.service.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: The shared browser test infrastructure tracks CDP target ID, loader ID, document URL and publication/template intent for every navigation or hot reload. A readiness event is accepted only when its target and loader correspond to the current navigation generation; older targets, superseded loader IDs, detached pages and late event frames are rejected rather than racing a later scenario. The helper is test infrastructure only, not a public browser API. It also proves short desktop/mobile viewports, publication IDs and viewer cleanup survive repeated reloads and hot reloads.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and every browser publication wait is correlated by targetId plus loaderId/navigation generation and rejects a synthetic stale event after a newer navigation."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves late CDP events from a previous target cannot replace PDF bytes, publication ID, Summary, metrics or stale canvas state."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 after repeated reload/hot-reload cycles at 1280 by 640 and 390 by 844 with no detached-target leak, overlap, width drift or reachable-control regression."
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0."

## acceptance

- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves PDF bytes and neutral source are fingerprinted exactly once per ingress/commit and the committed model is immutable.
- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves equal bytes/revision from an unrelated source fingerprint cannot reuse a publication cache entry, while identical committed bytes/source reuse the supplied fingerprint without rehashing.
- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves fingerprint mismatch, staging failure and stale commit preserve the prior PDF, Summary, repeat intent and generation metadata byte-for-byte.
- `bunx tsc --noEmit` exits 0.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and all existing template, data, projection, Summary and editor behaviors remain unchanged through the extracted services.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves app.ui.tsx contains composition/wiring only, no domain mutation or fetch-owned publication decision, while every feature service has one tested owner.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves repeat/projection commands reuse the committed document/publication fingerprint and do not perform a second byte digest.
- `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0.
- `bun test apps/preview/tests/reader.spec.ts --bail` exits 0 and proves viewer cache reuse consumes the supplied immutable identity and performs no new SHA-256 over identical publication bytes.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and proves low/high device-memory and idle/active interaction fixtures select deterministic pixel budgets without changing truthful CSS scale, page count or at-most-nine canvas ownership.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and a 100-publication long session returns to bounded canvas/proxy/loading-task counts, with destroyed superseded PDF.js tasks and no retained stale PDF byte buffers beyond the current publication.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and records peak/current heap, canvas count, proxy count and retained PDF bytes in a machine-specific evidence object without turning them into API promises.
- `bunx tsc --noEmit` exits 0.
- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and every browser publication wait is correlated by targetId plus loaderId/navigation generation and rejects a synthetic stale event after a newer navigation.
- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves late CDP events from a previous target cannot replace PDF bytes, publication ID, Summary, metrics or stale canvas state.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 after repeated reload/hot-reload cycles at 1280 by 640 and 390 by 844 with no detached-target leak, overlap, width drift or reachable-control regression.
- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T21:07:58.617Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/r-29021364-all/preview-decomposition-and-immutable-performance"}
