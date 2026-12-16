---
id: x-551018f9
title: "Show install commands only for the distribution channel supported by evidence"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T02:59:16.222Z
shipped-in:
  - "5c78c76d119c"
  - "15079539d16b"
---

# x-551018f9 — Show install commands only for the distribution channel supported by evidence

## goal

Tell the consumer whether the example uses a publicly published package, a verified archive or a local candidate before showing its setup.

## why

Read-only builds reproduced unverified PyPI and Packagist install commands in Preview Summary and Docs Playground, and unconditional extracted archive guidance in Preview Merge. The shared downloads registry already resolves package identity and recorded npm evidence.

## non-goals

- Publish packages, query a package registry at runtime, or change which SDK operates in Preview.

## slices

- global_gate: none

### S1 — Project installation provenance from the shared distribution evidence
- **Status**: done
- **Files**: `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/downloads.model.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/docs/src/data/distribution.service.ts`, `apps/docs/tests/distribution.spec.ts`
- **Gate**: type
- **Decisions**: Extend the shared downloads registry to project a small typed setup classification alongside resolved package identity. Public guidance requires an exact matching package, registry and version receipt with commit, tag and digest. An installable archive requires exact artifact provenance. A source tag, format capability or locally built rehearsal alone provides source or local guidance. Docs consumes the same identity projection while preserving compatibility and runtime enrichment. Preserve existing downloads metric behavior and add no registry calls to page rendering.
- acceptance:
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/distribution.spec.ts --bail`. Verify exact matching npm evidence enables its public command and link. Missing or mismatched receipts, source-only Git tags, differing local versions and unverified builds retain truthful source or local guidance. A synthetic exact archive receipt enables only the corresponding archive route."
  - "Run `bun run typecheck` and `bun run validate`."
- criterion-evidence: 1 pass libs/package-downloads/tests/downloads-cli.spec.ts @ad23783
- ledger: {"activeMs":270443,"agent":"gpt-6.2-sol","at":"2026-12-16T03:10:32.443Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-551018f9-S1/show-install-commands-only-for-the-distribution","wallMs":270443}
- criterion-evidence: 1 pass libs/package-downloads/tests/downloads-cli.spec.ts @ad23783
- shipped-in: `5c78c76d119c`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass libs/package-downloads/tests/downloads-cli.spec.ts @ad23783
- criterion-evidence: 1 pass libs/package-downloads/tests/downloads-cli.spec.ts @ad23783
- review-log: approved by gpt-5.6-luna — verified at 5c78c76d119c, validate exit 0 and tests 21/21 claimed, no recorded run cited; acceptance 2/2: (1) downloads-cli plus Docs distribution passed 21/21 with 163 expectations; exact receipt enables registry guidance while mismatched/source/local evidence stays t… (2) bun run typecheck and bun run validate passed — Genuine Luna S1 review on combined canonical delivery ae1c8099a7b88c696b68b6224021751d1edb9d9d; product S1 delivery 5c78c76d119c, distinct from S2 15079539d16b.

### S2 — Render the same verified setup in Preview and Docs examples
- **Status**: done
- **Files**: `libs/capabilities/capability.model.ts`, `libs/capabilities/capability-compiler.service.ts`, `libs/capabilities/sdk-source.registry.ts`, `libs/capabilities/sdk-operation-examples.service.ts`, `libs/capabilities/sdk-operation-examples.service.spec.ts`, `product/yampdf/bindings/ts/capability.json`, `product/yampdf/bindings/python/capability.json`, `product/yampdf/bindings/php/capability.json`, `product/yampdf/bindings/go/capability.json`, `product/yampdf/bindings/dotnet/capability.json`, `product/yampdf/bindings/java/capability.json`, `apps/preview/src/server/capabilities.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/features/summary/summary-feature.service.ts`, `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/tests/capabilities.spec.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/tests/playground.spec.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/sdk-media.spec.ts`
- **Gate**: type
- **Decisions**: Supply the shared setup projection from the existing Preview capability endpoint and Docs build. Project ordered setup from that same compiled evidence for Summary, Merge and Docs Playground. Retain prerequisites from language descriptors, including host transport and HTML browser setup, and stop describing publication there. Preserve generated code, clipboard, Summary archive and SDK execution. Label channels in English and Spanish using each application's existing locale tables and remove the separate Spanish Merge archive guidance. S1 source already landed on develop in 5c78c76d119c6e4da3f3c73e3dc05621a52f5bb3, so S2 can use it while both slices await independent review. Synchronize Docs setup links with example selection in site-controls.ui.ts.
- acceptance:
  - "Run `bun test libs/capabilities/sdk-operation-examples.service.spec.ts apps/preview/tests/capabilities.spec.ts apps/docs/tests/playground.spec.ts --bail`. Verify identical same-SDK guidance across example views, missing Python/PHP commands until exact public evidence, distinct verified archive and source guidance, both locale labels, browser guidance only for HTML and unchanged code, archive and execution selection."
  - "Run `bun test apps/preview/tests/sdk-media.spec.ts --bail` for evidence-safe generated setup with unchanged autoload behavior, and the localized Merge setup browser regression in `bun test apps/preview/tests/browser.spec.ts --bail` with the certified Preview runtime."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `15079539d16b`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 15079539d16b, validate exit 0 and tests 75/77 claimed, no recorded run cited; acceptance 3/3: (1) owner literal evidence at joined b23684e5c passed 21/21 with 729 expectations; same-SDK guidance, evidence distinctions, locales and selection behavior verifie… (2) sdk-media independently passed 14/14 with 3265 expectations; owner certified browser evidence passed 40/42 with 2 explicit installed-SDK skips and 0 failures, … (3) bun run typecheck and bun run validate passed — Genuine Luna S2 review on combined canonical delivery ae1c8099a7b88c696b68b6224021751d1edb9d9d; product S2 delivery 15079539d16b, distinct from S1 5c78c76d119c. Earlier unit failure is not presented as green; later certified evidence and hashes are explicit.

## acceptance

- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/distribution.spec.ts --bail`. Verify exact matching npm evidence enables its public command and link. Missing or mismatched receipts, source-only Git tags, differing local versions and unverified builds retain truthful source or local guidance. A synthetic exact archive receipt enables only the corresponding archive route.
- Run `bun test libs/capabilities/sdk-operation-examples.service.spec.ts apps/preview/tests/capabilities.spec.ts apps/docs/tests/playground.spec.ts --bail`. Verify identical same-SDK guidance across example views, missing Python/PHP commands until exact public evidence, distinct verified archive and source guidance, both locale labels, browser guidance only for HTML and unchanged code, archive and execution selection.
- Run `bun test apps/preview/tests/sdk-media.spec.ts --bail` for evidence-safe generated setup with unchanged autoload behavior, and the localized Merge setup browser regression in `bun test apps/preview/tests/browser.spec.ts --bail` with the certified Preview runtime.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T02:59:21.694Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-551018f9-all/work"}
