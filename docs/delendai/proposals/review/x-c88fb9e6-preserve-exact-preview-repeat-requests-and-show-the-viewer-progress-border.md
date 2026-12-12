---
id: x-c88fb9e6
title: "Preserve exact Preview repeat requests and show the viewer progress border"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T12:34:55.115Z
---

# x-c88fb9e6 — Preserve exact Preview repeat requests and show the viewer progress border

## goal

Make repeat counts truthful from the editor and templates to the exported PDF, and visibly indicate when Preview work is pending.

## why

Preview independently clamps requested copies to 2,000, so a two-page original can export 4,000 pages even if the user requested more. Its tests explicitly normalize distinct requests to one identity. The Rust engine separately enforces a 100,000 total-page limit. The viewer progress component sets data-state, while its styles match status classes it never renders, leaving the border invisible even while busy.

## non-goals

- Do not raise native resource ceilings or claim support for 200,000 copies before implementing and measuring a bounded repeat path.
- Do not change behavior for normal document exports, unrelated render types, registry publication or deployment.
- Do not redesign the entire Preview layout in this correctness fix.

## slices

- global_gate: none

### S1 — Preserve a requested count and expose the existing exact native limit
- **Status**: review
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/render/planner_service.rs`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/repeat-presets.ui.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/tests/document-state.spec.ts`, `apps/preview/tests/performance.spec.ts`, `apps/preview/tests/repeat.spec.ts`, `product/yampdf/core/build.rs`, `libs/native/native.helper.ts`, `tools/scripts/rust/native.helper.spec.ts`
- **Gate**: e2e
- **Decisions**: Use one neutral schema limit for Rust's existing bounded repeat output and Preview count validation. Preserve distinct user and template counts so neither the fingerprint nor the job silently substitutes a smaller count. Give an explicit localized diagnostic before sending unsupported copy counts, and preserve the previous final publication on invalid attempts. Rust still checks pages per source times copies. Exercise a generated two-page source above the old Preview cap and verify the actual exported page count independently from the viewport raster limit.
- acceptance:
  - "`bun test apps/preview/tests/document-state.spec.ts apps/preview/tests/repeat.spec.ts --bail` verifies imported and edited counts keep their intent and identity, decimals and out-of-range values are diagnosed, and valid values cross the former 2,000-copy clamp unchanged."
  - "`bun test apps/preview/tests/performance.spec.ts --timeout 120000 --bail` verifies the final download and separate document URL contain the requested page count or a localized explicit rejection; a stale previous publication is never attributed to a refused request."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib` and `bun run typecheck` and `bun run validate` exit zero."
  - "`bun test tools/scripts/rust/native.helper.spec.ts --bail` proves that worker inspection can carry default-bounded page measurements and that oversized inspection stdout and diagnostic stderr are stopped."
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @dc1a8c8
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @dc1a8c8
- criterion-evidence: 4 fail tools/scripts/rust/native.helper.spec.ts @dc1a8c8
- ledger: {"activeMs":1661861,"agent":"gpt-6.2-sol","at":"2026-12-12T13:45:57.861Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c88fb9e6-S1/preserve-exact-preview-repeat-requests-and-show","wallMs":3575861}
- shipped-in: `0ef8d982998b`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @dc1a8c8
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @dc1a8c8
- criterion-evidence: 4 fail tools/scripts/rust/native.helper.spec.ts @dc1a8c8

### S2 — Display the progress outline from the actual viewer state
- **Status**: review
- **Files**: `apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/tests/design.spec.ts`, `new:apps/preview/tests/viewer-progress.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the real rendered data-state attribute as the styling source for pending, success and error. The pending border has a visible rotating highlight with theme tokens, and a visible static border for reduced motion. Update the existing Chromium layout probe to exercise the actual state attribute and use a focused browser test for computed styles across themes and motion settings.
- acceptance:
  - "`bun test apps/preview/tests/viewer-progress.spec.ts --bail` verifies computed busy outline in all current themes and a visible stationary outline when reduced motion is requested, using the real component state and compiled SCSS."
  - "`bun run typecheck` and `bun run validate` exit zero."
- ledger: {"activeMs":1044000,"agent":"gpt-6.2-sol","at":"2026-12-12T12:54:04.007Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c88fb9e6-S2/wire-visible-preview-progress-outline","wallMs":1044000}
- criterion-evidence: 1 fail apps/preview/tests/viewer-progress.spec.ts @1b208d6
- shipped-in: `3032b7231197`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 fail apps/preview/tests/viewer-progress.spec.ts @1b208d6

## acceptance

- `bun test apps/preview/tests/document-state.spec.ts apps/preview/tests/repeat.spec.ts --bail` verifies imported and edited counts keep their intent and identity, decimals and out-of-range values are diagnosed, and valid values cross the former 2,000-copy clamp unchanged.
- `bun test apps/preview/tests/performance.spec.ts --timeout 120000 --bail` verifies the final download and separate document URL contain the requested page count or a localized explicit rejection; a stale previous publication is never attributed to a refused request.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib` and `bun run typecheck` and `bun run validate` exit zero.
- `bun test tools/scripts/rust/native.helper.spec.ts --bail` proves that worker inspection can carry default-bounded page measurements and that oversized inspection stdout and diagnostic stderr are stopped.
- `bun test apps/preview/tests/viewer-progress.spec.ts --bail` verifies computed busy outline in all current themes and a visible stationary outline when reduced motion is requested, using the real component state and compiled SCSS.
- `bun run typecheck` and `bun run validate` exit zero.
