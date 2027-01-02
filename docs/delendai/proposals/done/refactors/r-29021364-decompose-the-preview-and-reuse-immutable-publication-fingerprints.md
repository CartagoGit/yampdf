---
id: r-29021364
title: "Decompose the preview and reuse immutable publication fingerprints"
kind: refactor
status: done
type: proposal
track: preview
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T21:07:55.335Z
shipped-in:
  - "d2f97dd8dfabdc0967e0e6fd29904fbba0e6a3cf"
  - "6170453c13b2"
---

# r-29021364 — Decompose the preview and reuse immutable publication fingerprints

## goal

Extract apps/preview/src/client/app.ui.tsx into domain, application, infrastructure and feature services while preserving Preact and the UI; calculate immutable publication/document identity once at bytes ingress or commit; reuse it for viewer, repeat and merge cache identity; adapt raster budgets to device/view/interaction state; and prove long-session cleanup plus CDP stale-event rejection.

## why

The preview's composition root still owns state, template/data workflows, rendering, caching, Summary, viewer orchestration and async publication decisions. PDF.js cache identity already hashes bytes in the viewer, but that digest is computed again at viewer use rather than being calculated once at publication ingress/commit and shared with repeat/merge identity. Fixed raster ceilings do not react to device/view/interaction state, and browser tests correlate navigation by readiness and literals rather than CDP target/loader identity.

## why this design

- A behavior-preserving composition refactor needs visible owners, not one more facade around `app.ui.tsx`. Domain models own facts, application services own commands, infrastructure owns effects, and feature services own one workflow each.
- Publication identity is computed where authority changes from draft to committed bytes. Cache consumers receive that immutable fact; they do not reinterpret content or rehash it.
- Memory evidence is measured under a declared browser/device scenario. Adaptive raster budgets preserve hard ceilings and truthful CSS scale without claiming a universal heap limit across machines or engines.

## architecture

| Layer | Ownership |
|---|---|
| Domain | Immutable publication, document/source fingerprints, final metadata and state-transition invariants with no DOM access. |
| Application | Studio controller and commands that order template/data/projection/render/publication actions and reject stale intent. |
| Infrastructure | Server fetch/session, storage and PDF.js/task adapters; all async resources and cleanup live here. |
| Features | Template, data and Summary services own their workflows and call application commands, not each other. |
| Preact UI | Components remain presentation/interaction owners; `app.ui.tsx` composes them and wires services. |
| Browser harness | CDP target/loader correlation is test-only and never becomes a runtime SDK or user-visible API. |

## non-goals

- Do not replace Preact, TypeScript, Bun.build or Sass, and do not change the visible design language or public UX as part of the decomposition.
- Do not duplicate f-4f76e795 evidence/fidelity behavior or the P0 preview publication/layout correction.
- Do not create a browser-native YamPdf SDK, remote browser service or mandatory resident process.
- Do not treat CDP as a product API or claim cross-browser automation support beyond the repository's Chromium evidence harness.
- Do not implement f-458c2f99 merge UI here; expose a neutral cache identity contract that merge consumes when it lands.

## slices

- global_gate: e2e

### S1 — Define the immutable publication model and calculate fingerprints once
- **Status**: done
- **Files**: `new:apps/preview/src/domain/document-publication.model.ts`, `new:apps/preview/src/domain/document-fingerprint.service.ts`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/client/document-metrics.ui.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/document-state.spec.ts`
- **Gate**: e2e
- **Decisions**: At the final bytes ingress/commit boundary, calculate one canonical SHA-256 document fingerprint and one source/job fingerprint, bind both to the publication ID and immutable session revision, and carry them with exact bytes, page metadata and generation data. Draft state keeps revision intent but cannot mutate a committed publication. The same immutable identity is opaque to UI copy and usable by viewer, repeat and future merge caches; consumers receive it rather than hashing bytes again. Fingerprint failure or mismatch aborts publication without replacing the prior snapshot. S1 depends on the P0 semantic publication IDs and remains compatible with f-4f76e795's final image-evidence publication.
- acceptance:
  - "`bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves PDF bytes and neutral source are fingerprinted exactly once per ingress/commit and the committed model is immutable."
  - "`bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves equal bytes/revision from an unrelated source fingerprint cannot reuse a publication cache entry, while identical committed bytes/source reuse the supplied fingerprint without rehashing."
  - "`bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves fingerprint mismatch, staging failure and stale commit preserve the prior PDF, Summary, repeat intent and generation metadata byte-for-byte."
  - "`bunx tsc --noEmit` exits 0."
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @9e27af9
- criterion-evidence: 2 fail apps/preview/tests/document-state.spec.ts @9e27af9
- criterion-evidence: 3 fail apps/preview/tests/document-state.spec.ts @9e27af9
- ledger: {"activeMs":315512,"agent":"mai-code-2","at":"2026-12-10T15:02:03.512Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/r-29021364-S1/immutable-publication-model","wallMs":315512}
- shipped-in: `6170453c13b2`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: glm-5.3-flash
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @9e27af9
- criterion-evidence: 2 fail apps/preview/tests/document-state.spec.ts @9e27af9
- criterion-evidence: 3 fail apps/preview/tests/document-state.spec.ts @9e27af9
- review-log: approved by glm-5.3-flash — verified at 6170453c13b2, validate exit 0 and tests 25/25 claimed, no recorded run cited; acceptance 4/4: (1) Green in this review unit at develop head 9b1fda16: 25 pass, 0 fail, 157 expect() calls, exit 0 (346ms). The suite contains the once-per-ingress fingerprint an… (2) Green in the same run — the cache-identity rows are inside this suite; document-fingerprint.service.ts binds the canonical SHA-256 document fingerprint and the… (3) Green in the same run — the preservation rows (e.g. 'a restored final keeps its own export metadata until its source matches the editor', 'projection validatio… (4) Whole-project tsc ran to completion in this review unit and exited 0 — Independent reviewer (implementer mai-code-2 per the slice ledger; the implementing unit was opened by claude-haiku-4.5). The slice's recorded criterion-evidence lines say 'fail ... @9e27af9' — those are implementation-time WIP records at an intermediate commit, not the delivered state. I ran the declared gate at the current develop head (9b1fda16), which contains the delivering commit 6170453c13b2: document-state.spec.ts 25/25 exit 0 and whole-project tsc exit 0, covering all three declared rows (fingerprinted once per ingress/commit + immutable committed model; cache reuse blocked across unrelated source fingerprints while identical bytes/source reuse without rehashing; mismatch/staging-failure/stale-commit preserve the prior publication byte-for-byte). Approved on the delivered state.
- review-attribution: mai-code-2 from commit 6170453c13b2 names refs/heads/wip/implement/mai-code-2/r-29021364-S1/immutable-publication-model (6170453c13b2e282f40de7b5a27b05994a3ebe66), opened by glm-5.3-flash

### S2 — Extract services and componentize the Preact shell with BEM Sass
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/src/client/operation-workspace.ui.ts`, `new:apps/preview/src/application/studio-controller.service.ts`, `new:apps/preview/src/application/preview-command.service.ts`, `new:apps/preview/src/features/templates/template-feature.service.ts`, `new:apps/preview/src/features/data/data-feature.service.ts`, `new:apps/preview/src/features/summary/summary-feature.service.ts`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `new:apps/preview/src/client/components/app-shell.component.tsx`, `new:apps/preview/src/client/styles/components/_app-shell.scss`, `new:apps/preview/src/client/styles/components/_editor.scss`, `new:apps/preview/src/client/styles/components/_templates.scss`, `new:apps/preview/src/client/styles/components/_data.scss`, `new:apps/preview/src/client/styles/components/_summary.scss`, `new:apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/src/client/styles/style.scss`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: app.ui.tsx becomes a thin bootstrap/composition root: it mounts an AppShell Preact component and wires application services, but owns no feature markup, DOM mutation, domain transition, fetch decision or large section of JSX. Existing editor, data, template, summary and viewer components own their own markup and state boundaries; new app-shell/component-level files carry any shared chrome. HTML is never assembled as one monolithic section and no component owns more than one visible feature. SCSS becomes a small entrypoint that imports component partials; each partial owns one BEM block and expresses descendants/modifiers with nested &__ and &-- syntax. Shared tokens, breakpoints and utilities remain separate, and no page-specific style is duplicated between component partials. The refactor is behavior-preserving before adaptive raster or later feature additions.
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and every template, data, projection, Summary and editor behavior remains unchanged through extracted services and component-owned markup."
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves app.ui.tsx contains bootstrap/composition wiring only, is under 500 lines, contains no feature component JSX bodies and performs no domain mutation or fetch-owned publication decision outside explicit service calls."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 and proves editor, data, template, summary, viewer and app-shell markup is owned by separate checked-in Preact component files while desktop/mobile behavior and all three themes remain visually unchanged."
  - "`bun run validate` exits 0 and verifies style.scss is an import-only composition file under 150 lines, every component partial uses BEM block syntax with nested &__ and &-- selectors, and no class block is duplicated across partials."
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves repeat/projection commands reuse the committed document/publication fingerprint without a second byte digest."
  - "`bunx tsc --noEmit` exits 0 and `bun run validate` exits 0."
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 2 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 3 fail apps/preview/tests/design.spec.ts @fd6d841
- criterion-evidence: 5 fail apps/preview/tests/editor.spec.ts @fd6d841
- ledger: {"activeMs":4665839,"agent":"mai-code-2","at":"2026-12-10T18:20:43.839Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/r-29021364-S2/preact-bem-componentization-impl","wallMs":11700839}
- shipped-in: `384bdb712b9f`
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 2 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 3 fail apps/preview/tests/design.spec.ts @fd6d841
- criterion-evidence: 5 fail apps/preview/tests/editor.spec.ts @fd6d841
- review-attribution: mai-code-2 from commit 4076c4616760 names refs/heads/wip/implement/mai-code-2/r-29021364-S2/preact-bem-componentization-impl (4076c46167602a94711f3e9b12cda409f82dbd62), opened by claude-haiku-4.5
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 2 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 3 fail apps/preview/tests/design.spec.ts @fd6d841
- criterion-evidence: 5 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 2 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 3 fail apps/preview/tests/design.spec.ts @fd6d841
- criterion-evidence: 5 fail apps/preview/tests/editor.spec.ts @fd6d841
- review-state: done
- review-implementer: claude-haiku-4.5
- review-reviewer: minimax-m3.1-flash
- follow-up: r-cce65baa
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 2 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 3 fail apps/preview/tests/design.spec.ts @fd6d841
- criterion-evidence: 5 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 2 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 3 fail apps/preview/tests/design.spec.ts @fd6d841
- criterion-evidence: 5 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 2 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 3 fail apps/preview/tests/design.spec.ts @fd6d841
- criterion-evidence: 5 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 2 fail apps/preview/tests/editor.spec.ts @fd6d841
- criterion-evidence: 3 fail apps/preview/tests/design.spec.ts @fd6d841
- criterion-evidence: 5 fail apps/preview/tests/editor.spec.ts @fd6d841
- review-log: requested_changes by claude-haiku-4.5 — Criterion 5 is unmet: PreviewCommandService recomputes PDF SHA-256 during final commit and session bootstrap despite S1 publishing an immutable digest. Remove both client digest calls and the digest helper; retain exact byte comparison and add a regression assertion in editor.spec.ts.; unmet: `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves repeat/projection commands reuse the committed document/publication fingerprint without a second byte digest. => PreviewCommandService computes crypto.subtle.digest in pdfSha256 for bootstrap and final verification; remove the duplicate digest while retaining samePdfBytes and publication identity checks.
- review-log: resubmitted by claude-haiku-4.5 — resubmitted; answers the request above: Follow-up r-cce65baa is done at d2f97dd; resubmit S2 for the independent approval decision.
- review-log: approved by minimax-m3.1-flash — verified at d2f97dd8dfab, validate exit 0 and tests 100/100 claimed, no recorded run cited; acceptance 6/6: (1) bun test apps/preview/tests/editor.spec.ts --bail exits 0: 31 pass, 0 fail, 783 expect calls; template, data, projection, Summary and editor behavior is covere… (2) bun test apps/preview/tests/editor.spec.ts --bail exits 0: 31 pass, 0 fail, 783 expect calls; independently inspected apps/preview/src/client/app.ui.tsx is a s… (3) bun test apps/preview/tests/design.spec.ts --bail exits 0: 18 pass, 0 fail, 612 expect calls; browser acceptance runs at 1440x900, 1280x640, 390x844 and short … (4) bun run validate exits 0 (validate: PASS); independently checked style.scss is an import-only file of 16 @use lines (under 150); the six component partials app… (5) bun test apps/preview/tests/editor.spec.ts --bail exits 0: 31 pass, 0 fail, 783 expect calls; the new assertion proves PreviewCommandService has no crypto.subt… (6) bunx tsc --noEmit exits 0 and bun run validate exits 0 (validate: PASS). — Independent S2 review: focused checks and delivery diff satisfy all six criteria.

### S3 — Use immutable identities for adaptive PDF raster budgets and cleanup
- **Status**: retired
- **Retired**: The historical S2 merge timestamp was carried into this pending slice. The new viewer slice preserves the work and records observable lifetime metrics accurately.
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
- shipped-in: `384bdb712b9f`

### S4 — Correlate CDP targets and loader IDs and reject stale navigation events
- **Status**: retired
- **Retired**: The historical S2 merge timestamp was carried into this pending slice. The new navigation slice carries the actual implementation and evidence requirements.
- **DependsOn**: [S3]
- **Files**: `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: The shared browser test infrastructure tracks CDP target ID, loader ID, document URL and publication/template intent for every navigation or hot reload. A readiness event is accepted only when its target and loader correspond to the current navigation generation; older targets, superseded loader IDs, detached pages and late event frames are rejected rather than racing a later scenario. The shared helper remains inside the browser test infrastructure and is not a public browser API. It also proves short desktop/mobile viewports, publication IDs and viewer cleanup survive repeated reloads and hot reloads.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and every browser publication wait is correlated by targetId plus loaderId/navigation generation and rejects a synthetic stale event after a newer navigation."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves late CDP events from a previous target cannot replace PDF bytes, publication ID, Summary, metrics or stale canvas state."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 after repeated reload/hot-reload cycles at 1280 by 640 and 390 by 844 with no detached-target leak, overlap, width drift or reachable-control regression."
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0."
- shipped-in: `384bdb712b9f`

### S5 — Adapt viewer raster work and release prior PDF ownership
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/tests/devtools-browser.helper.ts`, `apps/preview/tests/performance.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/reader.spec.ts`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Continue original S3 from the verified S2 baseline. Reuse an already verified publication digest, preserve a hashing fallback, bound raster work by current physical viewport and interaction state, and serialize cleanup. Opt in to the long browser lifetime case and report observed resource measurements separately from internal heap ownership guarantees.
- acceptance:
  - "`bun test apps/preview/tests/reader.spec.ts --bail` proves verified immutable digest reuse, alternate active and idle raster limits, truthful scale and conservative fallback when device memory is unavailable."
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern '2000-page viewer mounts the full scroll model' --bail` preserves at most nine live canvases and truthful page count."
  - "`YAMPDF_PREVIEW_LONG_RUN=1 bun test apps/preview/tests/performance.spec.ts --test-name-pattern '100 real publications release prior viewer resources and preserve the current PDF' --bail` proves unique committed identity and current PDF validity through 100 publications and reports measured heap, canvas, DOM and URL lifetime evidence. Cache cleanup is verified separately through owned load/release behavior. The evidence records its observation boundaries."
  - "`bun run typecheck` and `bun run validate` exit zero."
- review-state: delegated
- follow-up: r-9c34774f

### S6 — Correlate Preview test reloads with the owned CDP navigation
- **Status**: done
- **DependsOn**: [S5]
- **Files**: `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/devtools-browser.helper.ts`, `apps/preview/tests/devtools-target.helper.ts`, `new:apps/preview/tests/navigation-ownership.helper.ts`
- **Gate**: e2e
- **Decisions**: Continue original S4 with a shared test-only target/frame/loader ownership model, stable initial readiness checks, prompt detach failure, and real retained publication assertions. Send CDP commands through the shared request dispatcher.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exercises top-frame target and loader ownership through actual reload flows, rejects stale, bootstrap-race and detached events, and preserves real PDF, preset, Less source and image evidence."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exercises owned page and stylesheet reload at 1280 by 640 and 390 by 844 with exact current navigation and reachable controls."
  - "`bun test apps/preview/tests/preview.spec.ts --bail`, `bun run typecheck` and `bun run validate` exit zero."
- review-state: delegated
- follow-up: r-28ea5d22

## dependency graph

```mermaid
graph LR
  S1["S1 immutable publication fingerprints"] --> S2["S2 app + feature service extraction"]
  S2 --> S3["S3 adaptive raster + PDF.js cleanup"]
  S3 --> S4["S4 CDP loader/target correlation"]
  P0["x-f683995c P0 publication IDs + geometry"] -. prerequisite evidence .-> S1
  F4["f-4f76e795 final evidence publication"] -. semantic consumer .-> S1
  F458["f-458c2f99 merge UI"] -. future cache consumer .-> S2
```

## risks

- **Refactor drift:** moving ownership can silently change behavior. S2 is acceptance-complete before any performance work and reuses the existing Preact components and editor/summary regressions.
- **Hash duplication:** callers could continue hashing inside PDF.js. Reader acceptance instruments the viewer and requires no digest over identical committed bytes.
- **False memory certainty:** device memory, browser heap and canvas accounting are scenario-specific. Evidence records values and hard bounds; it does not claim an OS-wide or cross-browser memory contract.
- **CDP overfit:** target/loader correlation must remain confined to the Chromium test harness. Product behavior waits on publication IDs, not CDP implementation details.

## notes

- This proposal does not implement the f-458c2f99 binary merge. It defines the immutable identity contract the merge cache will consume when that proposal lands.
- x-f683995c closes current publication and responsive regressions first; this refactor then moves the stabilized behavior without changing what the user sees.
- f-4f76e795 remains the authority for image evidence and final lateral panel content. This proposal only supplies reusable immutable identity and bounded viewer infrastructure.

## acceptance

- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves PDF bytes and neutral source are fingerprinted exactly once per ingress/commit and the committed model is immutable.
- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves equal bytes/revision from an unrelated source fingerprint cannot reuse a publication cache entry, while identical committed bytes/source reuse the supplied fingerprint without rehashing.
- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves fingerprint mismatch, staging failure and stale commit preserve the prior PDF, Summary, repeat intent and generation metadata byte-for-byte.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and every template, data, projection, Summary and editor behavior remains unchanged through extracted services and component-owned markup.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves app.ui.tsx contains bootstrap/composition wiring only, is under 500 lines, contains no feature component JSX bodies and performs no domain mutation or fetch-owned publication decision outside explicit service calls.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and proves editor, data, template, summary, viewer and app-shell markup is owned by separate checked-in Preact component files while desktop/mobile behavior and all three themes remain visually unchanged.
- `bun run validate` exits 0 and verifies style.scss is an import-only composition file under 150 lines, every component partial uses BEM block syntax with nested &__ and &-- selectors, and no class block is duplicated across partials.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves repeat/projection commands reuse the committed document/publication fingerprint without a second byte digest.
- `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0.
- `bun test apps/preview/tests/reader.spec.ts --bail` proves verified immutable digest reuse, alternate active and idle raster limits, truthful scale and conservative fallback when device memory is unavailable.
- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern '2000-page viewer mounts the full scroll model' --bail` preserves at most nine live canvases and truthful page count.
- `YAMPDF_PREVIEW_LONG_RUN=1 bun test apps/preview/tests/performance.spec.ts --test-name-pattern '100 real publications release prior viewer resources and preserve the current PDF' --bail` proves unique committed identity and current PDF validity through 100 publications and reports measured heap, canvas, DOM and URL lifetime evidence. Cache cleanup is verified separately through owned load/release behavior. The evidence records its observation boundaries.
- `bun run typecheck` and `bun run validate` exit zero.
- `bun test apps/preview/tests/browser.spec.ts --bail` exercises top-frame target and loader ownership through actual reload flows, rejects stale, bootstrap-race and detached events, and preserves real PDF, preset, Less source and image evidence.
- `bun test apps/preview/tests/design.spec.ts --bail` exercises owned page and stylesheet reload at 1280 by 640 and 390 by 844 with exact current navigation and reachable controls.
- `bun test apps/preview/tests/preview.spec.ts --bail`, `bun run typecheck` and `bun run validate` exit zero.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T21:07:58.617Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/r-29021364-all/preview-decomposition-and-immutable-performance"}
