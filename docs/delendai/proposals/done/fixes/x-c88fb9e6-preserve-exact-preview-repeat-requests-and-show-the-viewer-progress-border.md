---
id: x-c88fb9e6
title: "Preserve exact Preview repeat requests and show the viewer progress border"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T12:34:55.115Z
shipped-in:
  - "2e424d274853"
  - "3032b7231197"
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
- **Status**: done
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
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @dc1a8c8
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @dc1a8c8
- criterion-evidence: 4 fail tools/scripts/rust/native.helper.spec.ts @dc1a8c8
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @dc1a8c8
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @dc1a8c8
- criterion-evidence: 4 fail tools/scripts/rust/native.helper.spec.ts @dc1a8c8
- criterion-evidence: 1 fail apps/preview/tests/document-state.spec.ts @dc1a8c8
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @dc1a8c8
- criterion-evidence: 4 fail tools/scripts/rust/native.helper.spec.ts @dc1a8c8
- review-log: approved by glm-5.3-flash — verified at 2e424d274853, validate exit 0 and tests 100/100 claimed, no recorded run cited; acceptance 4/4: (1) Two runs. (a) At the DELIVERED tree (0ef8d982998b checked out, worktree provisioned with worker + engine): repeat.spec 17 pass, 0 fail, 235 expect() calls, exi… (2) The '400000-page file-backed preview' row (the file-backed publication with repeatCount=200000 and its download/publication-URL page-count assertions, plus the… (3) Ran at the re-delivered HEAD in this review unit: 7 pass, 0 fail, 17 expect() calls, exit 0 (1.34s) — including the delivered default-bounded page-measurement … (4) cargo test --locked --lib: 65 passed, 0 failed, exit 0 (1.95s); bun run typecheck exit 0; bun run validate PASS exit 0 — all in this review unit at the re-deli… — Independent reviewer (implementer gpt-6.2-sol). The re-delivery 2e424d274853 is the integration merge of the same implementing unit; my HEAD contains it. The delivery preserves bounded repeat page measurements in Preview: counts keep intent and identity past the former 2,000 clamp, invalid values are diagnosed locally, and worker inspection carries default-bounded page measurements with oversized output stopped. Judged on both the delivered tree (repeat.spec 17/17) and the re-delivered HEAD (native.helper.spec 7/7, cargo lib 65/65, the 400000-page row green, document-state rows green); typecheck and validate green. The HEAD source-text mismatch belongs to the in-flight f-e1e537b6 rewrite of preview-command.service.ts, named for its owner.

### S2 — Display the progress outline from the actual viewer state
- **Status**: done
- **Files**: `apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/tests/design.spec.ts`, `new:apps/preview/tests/viewer-progress.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the real rendered data-state attribute as the styling source for pending, success and error. The pending border has a visible rotating highlight with theme tokens, and a visible static border for reduced motion. Update the existing Chromium layout probe to exercise the actual state attribute and use a focused browser test for computed styles across themes and motion settings.
- acceptance:
  - "`bun test apps/preview/tests/viewer-progress.spec.ts --bail` verifies computed busy outline in all current themes and a visible stationary outline when reduced motion is requested, using the real component state and compiled SCSS."
  - "`bun run typecheck` and `bun run validate` exit zero."
- ledger: {"activeMs":1044000,"agent":"gpt-6.2-sol","at":"2026-12-12T12:54:04.007Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c88fb9e6-S2/wire-visible-preview-progress-outline","wallMs":1044000}
- criterion-evidence: 1 fail apps/preview/tests/viewer-progress.spec.ts @1b208d6
- shipped-in: `3032b7231197`
- criterion-evidence: 1 fail apps/preview/tests/viewer-progress.spec.ts @1b208d6
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- criterion-evidence: 1 fail apps/preview/tests/viewer-progress.spec.ts @1b208d6
- criterion-evidence: 1 fail apps/preview/tests/viewer-progress.spec.ts @1b208d6
- review-log: approved by glm-5.3-flash — verified at 3032b7231197, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in this review unit: 1 pass, 0 fail, 4 expect() calls, exit 0 (1.49s) — the real component state with compiled SCSS proves the computed… (2) bun run typecheck exit 0; bun run validate PASS exit 0 in this review unit — Independent reviewer (implementer gpt-6.2-sol; the viewer-progress border work landed via 3032b7231197). The busy outline is computed from real component state with compiled SCSS: all current themes covered and a visible stationary outline under reduced motion — the dedicated viewer-progress suite is green (1/1). Supporting design rows (token-based themes incl. brand/light/dark, reduced-motion override) pass green in the same unit. The three failing design rows ('template/data studio is operable and preserves real measurements') are a payload-shape drift from the LATER ranged-publications work (1ba78a9f 'opt into ranged large-repeat publications' — the assertion expects a boolean while the browser now returns an array of measurement cycles), named for that owner; it does not touch this slice's viewer-progress criteria or files. typecheck 0 and validate PASS 0.

## acceptance

- `bun test apps/preview/tests/document-state.spec.ts apps/preview/tests/repeat.spec.ts --bail` verifies imported and edited counts keep their intent and identity, decimals and out-of-range values are diagnosed, and valid values cross the former 2,000-copy clamp unchanged.
- `bun test apps/preview/tests/performance.spec.ts --timeout 120000 --bail` verifies the final download and separate document URL contain the requested page count or a localized explicit rejection; a stale previous publication is never attributed to a refused request.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib` and `bun run typecheck` and `bun run validate` exit zero.
- `bun test tools/scripts/rust/native.helper.spec.ts --bail` proves that worker inspection can carry default-bounded page measurements and that oversized inspection stdout and diagnostic stderr are stopped.
- `bun test apps/preview/tests/viewer-progress.spec.ts --bail` verifies computed busy outline in all current themes and a visible stationary outline when reduced motion is requested, using the real component state and compiled SCSS.
- `bun run typecheck` and `bun run validate` exit zero.
