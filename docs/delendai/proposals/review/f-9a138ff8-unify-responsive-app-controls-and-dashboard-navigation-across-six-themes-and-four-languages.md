---
id: f-9a138ff8
title: "Unify responsive app controls and dashboard navigation across six themes and four languages"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T18:21:31.636Z
---

# f-9a138ff8 — Unify responsive app controls and dashboard navigation across six themes and four languages

## goal

Make the dashboard, playground, distribution, downloads, benchmarks and local Preview share accessible preferences, readable layouts and discoverable tasks from phone to desktop.

## why

The dashboard promotes a loopback dependency, narrow screens lose usable space and theme-independent badges and code panels disagree with Preview. Binary language switches cannot preserve the current route for more locales.

## non-goals

- No hosted execution of private documents, SDK protocol change, release promotion or duplication of brand assets.

## slices

- global_gate: none

### S1 — Share typed locales, responsive controls and semantic colors across hosted and local apps
- **Status**: review
- **Files**: `libs/capabilities/preview-link-preferences.constant.ts`, `libs/app-shell/preferences.component.tsx`, `libs/app-shell/preferences.service.ts`, `libs/app-shell/preview-chrome.constant.ts`, `libs/app-shell/preview-chrome.component.tsx`, `libs/app-shell/navigation.service.ts`, `libs/app-shell/tests/navigation.spec.ts`, `libs/app-shell/_theme.scss`, `libs/app-shell/_primitives.scss`, `libs/app-shell/_chrome.scss`, `libs/app-shell/_select.scss`, `libs/app-shell/app-header.component.tsx`, `apps/docs/src/styles/base.scss`, `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/data/app-versions.service.ts`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/tests/site-build.spec.ts`, `apps/docs/tests/shell-handoff.spec.ts`, `apps/docs/tests/app-versions.spec.ts`, `apps/docs/tests/downloads.spec.ts`, `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/benchmarks.spec.ts`, `apps/docs/tests/distribution.spec.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/local-pdf-open.ui.ts`, `apps/preview/src/client/icons.ui.ts`, `apps/preview/src/client/styles/components/_responsive.scss`, `apps/preview/src/client/styles/components/_buttons.scss`, `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/src/client/styles/components/_app-shell.scss`, `apps/preview/src/client/styles/components/_controls.scss`, `apps/preview/src/client/styles/_foundation.scss`, `apps/preview/tests/preview-ui.unit.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/dropdown.spec.ts`, `apps/benchmarks/src/styles/studio.scss`, `apps/benchmarks/src/client/studio.ui.tsx`, `apps/benchmarks/src/components/native-capacity-panel.component.tsx`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/downloads/src/styles/downloads.scss`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/downloads/src/client/downloads.ui.tsx`, `new:libs/app-shell/tests/locales.spec.ts`, `new:apps/docs/src/styles/_dashboard.scss`, `apps/preview/src/client/data-presets.ui.ts`, `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/client/repeat-presets.ui.ts`, `apps/preview/src/client/template-gallery.registry.ts`, `apps/preview/src/client/template-manager.ui.ts`, `apps/preview/templates/badge.template.json`, `apps/preview/templates/case-study.template.json`, `apps/preview/templates/catalog.template.json`, `apps/preview/templates/certificate.template.json`, `apps/preview/templates/data-variants.registry.json`, `apps/preview/templates/event-ticket.template.json`, `apps/preview/templates/invoice.template.json`, `apps/preview/templates/label.template.json`, `apps/preview/templates/labels.template.json`, `apps/preview/templates/lookbook.template.json`, `apps/preview/templates/magazine.template.json`, `apps/preview/templates/menu.template.json`, `apps/preview/templates/mixed.template.json`, `apps/preview/templates/portfolio.template.json`, `apps/preview/templates/proposal.template.json`, `apps/preview/templates/recipe.template.json`, `apps/preview/templates/report.template.json`, `apps/preview/templates/resume.template.json`, `apps/preview/templates/shipping-label.template.json`, `apps/preview/templates/unicode.template.json`, `apps/preview/tests/editor.spec.ts`, `new:libs/app-shell/operation-titles.constant.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `.github/workflows/pages.yml`, `apps/docs/src/server/dev.script.ts`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `new:apps/benchmarks/src/components/coverage.component.tsx`, `new:apps/docs/src/components/reader.component.tsx`, `new:apps/docs/src/client/reader.ui.ts`, `new:apps/docs/src/styles/_reader.scss`, `new:apps/docs/tests/reader.spec.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/tests/reader.spec.ts`, `apps/preview/tests/template-operation.spec.ts`, `apps/preview/tests/repeat.spec.ts`, `new:apps/benchmarks/src/data/measurement.service.ts`
- **Gate**: type
- **Decisions**: Use one preference registry for routes, metadata, hydration, controls and preview links. Add French and Portuguese, Paper and Iris. Use shared Preact primitives and nested BEM Sass, preserve reduced motion, keyboard navigation and offline behavior. Put hosted actions first and distinguish the optional local process.
- acceptance:
  - "Run `bun test libs/app-shell/tests apps/docs/tests apps/preview/tests/preview-ui.unit.spec.ts` with route, translation, contrast and mobile checks. Inspect the built site in pinned Chromium."
  - "Run `bun run typecheck` and `bun run validate`. Preserve all existing language URLs and the current package when switching locale."
- shipped-in: `6a5dcbc7487c`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S2 — Measure ordered file and in-memory PDF merges independently in the certified Python comparison lane
- **Status**: review
- **Files**: `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/tests/refresh.spec.ts`, `tools/scripts/benchmark-artifacts/README.md`
- **Gate**: type
- **Decisions**: Use the existing pinned toolbox, verified package identities, canonical workloads, separate input receipts and current plan slots. Preserve previous evidence on failure.
- acceptance:
  - "Run `bun test tools/scripts/benchmark-artifacts/tests/` to cover separate workload slots, idempotency, failed refreshes and current versions. Verify live locally when certified inputs are available."
- shipped-in: `e65642f2a10e`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S3 — Verify and refresh paired HTML invoice renders with WeasyPrint
- **Status**: review
- **DependsOn**: [S2]
- **Files**: `libs/benchmark-contract/artifacts/verify.service.ts`, `new:libs/benchmark-contract/artifacts/render-verification.service.ts`, `new:tools/scripts/benchmark-artifacts/tests/render-verification.spec.ts`, `tools/scripts/benchmark/run.script.ts`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/README.md`, `new:tools/scripts/benchmark-artifacts/render-plan.service.ts`, `new:tools/scripts/benchmark-artifacts/tests/render-plan.spec.ts`, `.github/workflows/benchmarks.yml`, `tools/scripts/benchmark-artifacts/tests/runner-fingerprint.spec.ts`, `libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts`
- **Gate**: type
- **Decisions**: Reuse the offline cold runner and pinned browser. Retain all independent text geometry and raster receipts and only present equivalent pairs.
- acceptance:
  - "Run the invoice pairs against locked WeasyPrint, verify raw artifacts and reject tampering. Keep verified merge results during render outages."
- shipped-in: `38c82778e5ff`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S4 — Expand single-page comparison coverage with independently verified render workloads
- **Status**: review
- **DependsOn**: [S3, S1, S2]
- **Files**: `libs/benchmark-contract/workload.registry.ts`, `libs/benchmark-contract/tests/workloads.spec.ts`, `tools/scripts/benchmark/benchmark.service.ts`, `tools/scripts/benchmark/run.script.ts`, `tools/scripts/benchmark/tests/runner.spec.ts`, `tools/scripts/benchmark/README.md`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/tests/render-plan.spec.ts`, `tools/scripts/benchmark-artifacts/README.md`, `.github/workflows/benchmarks.yml`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/docs/tests/benchmarks.spec.ts`, `fixtures/benchmarks/render-documents.json`, `libs/benchmark-contract/corpus.service.ts`
- **Gate**: type
- **Decisions**: Use existing deterministic media and shipping fixtures, preserve the declared geometric, text and pixel thresholds and retain successful results if a different workload fails.
- acceptance:
  - "Run `bun test tools/scripts/benchmark/tests tools/scripts/benchmark-artifacts/tests libs/benchmark-contract`, execute each admitted render pair and exercise the comparison selector against a real artifact."
- shipped-in: `87ca43b3b240`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S5 — Keep package channel terminology aligned with parallel distribution work
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `apps/downloads/src/components/downloads-copy.constant.ts`, `libs/app-shell/tests/locales.spec.ts`
- **Gate**: type
- **Decisions**: Align the already prepared secondary channel keys across all four locales and verify the combined tree without moving the promotion head.
- acceptance:
  - "Run `bun test libs/app-shell/tests/locales.spec.ts` and `bun run typecheck` with the pending secondary channel unit applied."
- shipped-in: `328fe11b1d6b`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S6 — Separate managed browser setup from timed Docs interaction tests
- **Status**: review
- **DependsOn**: [S4]
- **Files**: `apps/docs/tests/benchmarks.spec.ts`, `apps/docs/tests/shell-handoff.spec.ts`, `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/reader.spec.ts`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/tests/downloads.spec.ts`, `new:apps/docs/tests/browser-fixture.helper.ts`
- **Gate**: type
- **Decisions**: Provision the pinned runtime once per test file before starting timed interactions and skip provisioning for an absent benchmark artifact.
- acceptance:
  - "Run `bun test apps/docs/tests` with managed Chrome and verify cold checkout setup separately."
- shipped-in: `c848bd6a67a3`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S7 — Carry the banner typography, linework and shapes into the shared interface
- **Status**: review
- **DependsOn**: [S6, S1]
- **Files**: `libs/app-shell/_theme.scss`, `libs/app-shell/_chrome.scss`, `libs/app-shell/_primitives.scss`, `apps/docs/src/styles/_dashboard.scss`, `apps/benchmarks/src/styles/studio.scss`, `apps/docs/tests/site-shell.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`
- **Gate**: type
- **Decisions**: Use shared shape and type scales, visible focus and restrained editorial accents for every theme.
- acceptance:
  - "Run `bun test apps/docs/tests libs/app-shell/tests` and inspect narrow and wide screenshots."
- shipped-in: `89f57975a838`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S8 — Measure two, ten and one hundred source merges through Python file and memory APIs
- **Status**: review
- **DependsOn**: [S4]
- **Files**: `libs/benchmark-contract/workload.registry.ts`, `tools/scripts/benchmark/benchmark.service.ts`, `tools/scripts/benchmark/run.script.ts`, `tools/scripts/benchmark/tests/runner.spec.ts`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/README.md`, `apps/benchmarks/src/components/studio-view.component.tsx`
- **Gate**: type
- **Decisions**: Derive the Python ordered workload set from the contract and check every output page including three-digit markers. Keep the JavaScript workload unchanged.
- acceptance:
  - "Run `bun test tools/scripts/benchmark/tests tools/scripts/benchmark-artifacts/tests` and verify paired Python merge receipts and browser selection."
- shipped-in: `e65642f2a10e`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S9 — Compare the public npm SDK and pdf-lib across all admissible cold memory merge sizes
- **Status**: review
- **DependsOn**: [S8]
- **Files**: `tools/scripts/benchmark/run.script.ts`, `tools/scripts/benchmark/js-participant-helper.script.mjs`, `tools/scripts/benchmark-artifacts/refresh.script.ts`, `tools/scripts/benchmark-artifacts/README.md`, `tools/scripts/benchmark-artifacts/tests/refresh.spec.ts`
- **Gate**: type
- **Decisions**: Select cold memory profiles from the same ordered merge registry as Python and enforce declared counts in the JS participant.
- acceptance:
  - "Run benchmark tests, verify real paired npm measurements and check unchanged artifact reuse."
- shipped-in: `e65642f2a10e`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test libs/app-shell/tests apps/docs/tests apps/preview/tests/preview-ui.unit.spec.ts` with route, translation, contrast and mobile checks. Inspect the built site in pinned Chromium.
- Run `bun run typecheck` and `bun run validate`. Preserve all existing language URLs and the current package when switching locale.
- Run `bun test tools/scripts/benchmark-artifacts/tests/` to cover separate workload slots, idempotency, failed refreshes and current versions. Verify live locally when certified inputs are available.
- Run the invoice pairs against locked WeasyPrint, verify raw artifacts and reject tampering. Keep verified merge results during render outages.
- Run `bun test tools/scripts/benchmark/tests tools/scripts/benchmark-artifacts/tests libs/benchmark-contract`, execute each admitted render pair and exercise the comparison selector against a real artifact.
- Run `bun test libs/app-shell/tests/locales.spec.ts` and `bun run typecheck` with the pending secondary channel unit applied.
- Run `bun test apps/docs/tests` with managed Chrome and verify cold checkout setup separately.
- Run `bun test apps/docs/tests libs/app-shell/tests` and inspect narrow and wide screenshots.
- Run `bun test tools/scripts/benchmark/tests tools/scripts/benchmark-artifacts/tests` and verify paired Python merge receipts and browser selection.
- Run benchmark tests, verify real paired npm measurements and check unchanged artifact reuse.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":5558000,"agent":"gpt-6.3-astra","at":"2026-12-29T18:21:43.623Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-9a138ff8-all/unified-app-design","wallMs":9234000}
