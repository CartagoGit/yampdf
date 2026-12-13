---
id: f-70be4c88
title: "Drive preview operations, languages, templates and authoring help from one YamPdf capability catalog"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-10
delendai-version: 0.4.18
createdAt: 2026-12-10T13:02:26.626Z
shipped-in:
  - "369d7e1be9329c9d3cc0cfea5fd49b9c8e5525bc"
---

# f-70be4c88 — Drive preview operations, languages, templates and authoring help from one YamPdf capability catalog

## goal

Make the core contract and binding manifests the executable source of truth for every operation, language, input shape, generated SDK example, linter/completion descriptor and operation-specific template group exposed by the Preview.
Add a new language, operation or template category once in the library-owned registry and see it automatically in the Preview without editing a manual Preview switch, array or hardcoded operation list.

## why

The Preview currently duplicates SDK language choices and operation assumptions while its template/data workspaces are render-centered even though the library also supports merge, split, inspect, compose, repeat and save.
Owner feedback requires examples and callbacks for every library operation, linter and IntelliSense for HTML/styles/JSON/SDK code, operation-grouped templates and automatic discovery when a new language is added. A Preview-local list would drift immediately and cannot satisfy that requirement.
A versioned capability catalog built from the core contract plus binding package metadata gives the CLI, Preview, generated Summary and tests one machine-readable contract without moving PDF execution into the Preview.

## non-goals

- Do not implement PDF parsing, operation execution or SDK behavior in the Preview; it consumes core/worker/binding behavior.
- Do not add a second source language list, operation enum or codegen registry inside the Preview.
- Do not migrate to a new editor framework or claim a browser-native YamPdf SDK.
- Do not add telemetry, remote uploads, package publication or an implicit API version bump.

## slices

- global_gate: e2e

### S1 — Compile and expose the core operation capability catalog
- **Status**: done
- **Files**: `product/yampdf/core/contract/job.schema.json`, `new:product/yampdf/core/contract/capabilities.schema.json`, `new:product/yampdf/core/contract/capability.registry.json`, `new:product/yampdf/core/src/contract/capability_registry.rs`, `product/yampdf/core/src/contract/mod.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `new:product/yampdf/core/tests/capability_catalog_spec.rs`, `new:product/yampdf/core/tests/worker_capabilities_spec.rs`, `core/contract/capabilities.schema.json`, `core/contract/capability.registry.json`, `core/src/contract/capability_registry.rs`, `core/src/contract/mod.rs`, `core/src/transport/worker_service.rs`, `core/tests/capability_catalog_spec.rs`, `core/tests/worker_capabilities_spec.rs`
- **Gate**: e2e
- **Decisions**: The registry owns library capabilities. It is versioned and compiled from the neutral contract; operation names, field shapes, requiredness, binary/path input kinds, result kinds and example identifiers are validated centrally. Existing worker operations remain unchanged and the capability response is additive.
- acceptance:
  - "`cd product/yampdf/core && cargo test --release --test capability_catalog_spec -- --test-threads=1` exits 0 and every operation in job.schema.json has one non-deprecated capability entry with exact required/optional fields, supported input kinds, examples and stable diagnostic vocabulary."
  - "`cd product/yampdf/core && cargo test --release --test worker_capabilities_spec -- --test-threads=1` exits 0 and the capabilities worker operation returns one versioned catalog without launching the render engine, reading temporary files or changing existing operation responses."
  - "`cd product/yampdf/core && cargo test --release --test worker_capabilities_spec -- --test-threads=1` exits 0 and a synthetic added operation/schema field appears automatically while an undeclared/dangling operation fails the catalog check."
  - "`bun run validate` exits 0 and capability schema, registry, job schema and worker tests agree."
- ledger: {"activeMs":79669,"agent":"mai-code-2","at":"2026-12-10T14:02:12.669Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/f-70be4c88-S1/core-capability-catalog","wallMs":79669}
- shipped-in: `3f584702fe6f`
- review-state: delegated
- review-implementer: mai-code-2
- review-reviewer: mai-code-2-flash
- follow-up: f-c79758d8
- review-log: requested_changes by mai-code-2-flash — S1 changes in G22: catalog 4/4, worker 3/3 and validate PASS; declared core/ File paths are stale and block approval of commit 3f584702fe6f.; unmet: `bun run validate` exits 0 and capability schema, registry, job schema and worker tests agree. => validate PASS and all specs green, but the slice snapshot does not agree with the tree: its declared Files still list core/contract/capabilities.schema.json, core/contract/capability.registry.json, core/src/contract/capability_registry.rs, core/src/contract/mod.rs, core/src/transport/worker_service.rs, core/tests/capability_catalog_spec.rs and core/tests/worker_capabilities_spec.rs, which were renamed under product/yampdf/core by f08ddf35249b; amend Files to the paths as they stand
- review-attribution: mai-code-2 from commit 3f584702fe6f names refs/heads/wip/implement/mai-code-2/f-70be4c88-S1/core-capability-catalog (3f584702fe6f5f0d9b6a2a13ec0f3ad65a44e0c8), opened by mai-code-2-flash

### S2 — Discover bindings, SDK languages and code examples from package-owned descriptors
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `new:libs/capabilities/capability-compiler.service.ts`, `new:libs/capabilities/capability.model.ts`, `new:product/yampdf/bindings/capability.schema.json`, `new:product/yampdf/bindings/c/capability.json`, `new:product/yampdf/bindings/ts/capability.json`, `new:product/yampdf/bindings/python/capability.json`, `new:product/yampdf/bindings/php/capability.json`, `new:tools/scripts/capabilities/compile-capabilities.script.ts`, `new:tools/scripts/capabilities/capabilities.spec.ts`, `product/yampdf/bindings/README.md`, `bindings/README.md`, `bindings/c/capability.json`, `bindings/capability.schema.json`, `bindings/php/capability.json`, `bindings/python/capability.json`, `bindings/ts/capability.json`
- **Gate**: e2e
- **Decisions**: Each binding owns its language-specific descriptor beside its implementation. The reusable compiler lives under libs/capabilities and validates descriptors against package exports and the S1 operation catalog, then emits one deterministic catalog. The tools script is only a CLI wrapper for check/output commands; apps/preview imports the libs compiler/service later and never imports tools. A new supported language is a binding descriptor plus implementation, never a Preview edit.
- acceptance:
  - "`bun tools/scripts/capabilities/compile-capabilities.script.ts --check` exits 0 and compiles core operations plus every binding capability descriptor in bindings/ into one deterministic catalog."
  - "`bun test tools/scripts/capabilities/capabilities.spec.ts --bail` exits 0 and a synthetic new binding folder with one valid capability.json appears automatically with its language, entrypoint, setup and export names without editing a central language list."
  - "`bun test tools/scripts/capabilities/capabilities.spec.ts --bail` exits 0 and a descriptor that names a missing exported SDK function, unsupported operation or undeclared language MIME/text mode fails with the exact binding and field."
  - "`bun run validate` exits 0 and every checked-in binding is represented exactly once."
- criterion-evidence: 2 fail tools/scripts/capabilities/capabilities.spec.ts @fa01ea6
- criterion-evidence: 3 fail tools/scripts/capabilities/capabilities.spec.ts @fa01ea6
- ledger: {"activeMs":470626,"agent":"mai-code-2","at":"2026-12-10T14:12:12.626Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/f-70be4c88-S2/binding-capability-compilation","wallMs":470626}
- shipped-in: `598e13cab32e`
- review-state: delegated
- review-implementer: mai-code-2
- review-reviewer: mai-code-2-flash
- follow-up: f-7ce50c5f
- criterion-evidence: 2 fail tools/scripts/capabilities/capabilities.spec.ts @fa01ea6
- criterion-evidence: 3 fail tools/scripts/capabilities/capabilities.spec.ts @fa01ea6
- review-log: requested_changes by mai-code-2-flash — S2 implementation passed, but its candidate snapshot is stale and cannot be approved until proposal Files are amended.; unmet: `bun tools/scripts/capabilities/compile-capabilities.script.ts --check` exits 0 and compiles core operations plus every binding capability descriptor in bindings/ into one deterministic catalog. => The command passes on current G15 (12 operations, 10 languages, deterministic catalog), but candidate 598e13ca declares renamed bindings/ paths and is therefore a stale snapshot; approval evidence cannot remain verifiable for the declared file set.
- review-attribution: mai-code-2 from commit 598e13cab32e names refs/heads/wip/implement/mai-code-2/f-70be4c88-S2/binding-capability-compilation (598e13cab32ee7476994b56048600b2435681690), opened by mai-code-2-flash

### S3 — Render operation, language and template workspaces from the compiled catalog
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `new:apps/preview/src/server/capabilities.service.ts`, `apps/preview/src/server/preview.script.ts`, `new:apps/preview/src/client/capability-catalog.model.ts`, `new:apps/preview/src/client/operation-workspace.ui.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/style.scss`, `new:apps/preview/tests/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: Operation and language controls are generated at runtime from the compiled catalog. Templates remain presentation examples but declare the capability they demonstrate; render, merge, split, inspect, compose, repeat and save examples are grouped by that stable operation ID.
- acceptance:
  - "`bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 and `/api/capabilities` returns the exact compiled catalog while the Preview renders operation groups and supported language choices from it with no hardcoded render/merge/compose operation array."
  - "`bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 and a synthetic catalog operation appears in its own workspace group, shows required/optional fields and produces a correct neutral job without a Preview source edit."
  - "`bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves operation/template groups, tabs, focus and controls do not overlap in brand/light/dark themes."
  - "`bunx tsc --noEmit` exits 0."
- criterion-evidence: 1 fail apps/preview/tests/capabilities.spec.ts @b7ae4af
- criterion-evidence: 2 fail apps/preview/tests/capabilities.spec.ts @b7ae4af
- criterion-evidence: 3 fail apps/preview/tests/capabilities.spec.ts @b7ae4af
- ledger: {"activeMs":69487,"agent":"mai-code-2","at":"2026-12-10T14:46:50.487Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/f-70be4c88-S3/preview-capability-workspaces","wallMs":1532487}
- shipped-in: `45d50d1c5d4e`
- review-state: delegated
- review-implementer: mai-code-2
- review-reviewer: mai-code-2-flash
- follow-up: f-da6fff32
- criterion-evidence: 1 fail apps/preview/tests/capabilities.spec.ts @b7ae4af
- criterion-evidence: 2 fail apps/preview/tests/capabilities.spec.ts @b7ae4af
- criterion-evidence: 3 fail apps/preview/tests/capabilities.spec.ts @b7ae4af
- review-log: requested_changes by mai-code-2-flash — S3 changes in G15: catalog and synthetic workspace behavior passed; 1280x640 three-theme viewport matrix is missing from the capabilities run.; unmet: `bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves operation/template groups, tabs, focus and controls do not overlap in brand/light/dark themes. => capabilities run proved 1440px and 390px only; no 1280x640 brand/light/dark overlap matrix was observed in the named spec output
- review-attribution: mai-code-2 from commit 45d50d1c5d4e names refs/heads/wip/implement/mai-code-2/f-70be4c88-S3/preview-capability-workspaces (45d50d1c5d4ea774e8821589d699ecf8ca8f935a), opened by mai-code-2-flash

### S4 — Show catalog inputs and offer runtime-specific callback suggestions
- **Status**: done
- **DependsOn**: [S3]
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `new:apps/preview/src/client/authoring-assistance.service.ts`, `new:apps/preview/src/client/capability-completion.ui.ts`, `apps/preview/src/client/code-diagnostics.ui.ts`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/operation-workspace.ui.ts`, `apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/src/client/styles/components/_data.scss`, `apps/preview/src/client/styles/components/_editor.scss`, `new:apps/preview/src/domain/projection-callback.contract.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `new:apps/preview/tests/authoring-assistance.spec.ts`, `apps/preview/tests/capabilities.spec.ts`, `new:apps/preview/tests/capability-completion.spec.ts`, `new:apps/preview/tests/projection-callback-contract.spec.ts`, `apps/preview/tests/repeat.spec.ts`, `new:libs/capabilities/operation-field-metadata.service.spec.ts`, `new:libs/capabilities/operation-field-metadata.service.ts`
- **Gate**: e2e
- **Decisions**: Read field types, alternatives and explicit defaults from the canonical job schema and the selected compiled operation. Use one app-local callback signature for the browser adapter, diagnostics and the Node, Python and PHP projection request wrappers. Suggestions preserve the active editor selection, support keyboard navigation and regular Tab, and do not initiate projection execution. Example-only SDKs and C neutral jobs have no runnable callback guidance.
- acceptance:
  - "The authoring and metadata tests verify schema-driven field options and explicit defaults, no fabricated options, and a synthetic field discovered without a Preview property list."
  - "At 1440 and 390 widths, opening the Inputs reference remains within the viewport; Control+Space opens the callback suggestion list, selecting an item inserts at the caret and restores focus, and C mode hides callback suggestions."
  - "The existing Preview projection tests prove Bun, Python and PHP syntax validation shares the fourth argument and preserve real output, cancellation, isolation and consent across runtimes."
  - "Strict TypeScript and the declared project validation pass."
- ledger: {"activeMs":27591,"agent":"gpt-6.2-sol","at":"2026-12-11T16:23:02.591Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-70be4c88-S4/catalog-driven-editor-assistance","wallMs":27591}
- shipped-in: `794e0d477429`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 369d7e1be932, validate exit 0 and tests 60/60 claimed, no recorded run cited; acceptance 4/4: (1) authoring-assistance 2/2, completion 4/4, callback-contract 2/2 and operation-field-metadata 4/4 passed (2) capability-completion 4/4 and capabilities 5/5 at 1440/390 passed (3) projection 31/31 and repeat 17/17 passed (4) bun x tsc --noEmit and bun run validate passed — S4 independently reviewed in G15 against latest delivery 369d7e1be932: authoring/metadata/completion/callback/repeat/projection 60/60 plus tsc and validate.
- review-attribution: gpt-6.2-sol from commit 369d7e1be932 names refs/heads/wip/implement/gpt-6.2-sol/f-70be4c88-S6/catalog-sdk-examples-and-options (369d7e1be9329c9d3cc0cfea5fd49b9c8e5525bc), opened by mai-code-2-flash

### S5 — Make templates and data variants operation-aware and automatically grouped
- **Status**: done
- **DependsOn**: [S3, S4]
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `new:apps/preview/src/client/data-preset-capability.ui.ts`, `apps/preview/src/client/data-presets.ui.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/components/_data.scss`, `apps/preview/src/client/styles/components/_templates.scss`, `new:apps/preview/src/client/template-operation.model.ts`, `apps/preview/src/features/data/data-feature.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/templates/README.md`, `apps/preview/templates/data-variants.registry.json`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/capabilities.spec.ts`, `apps/preview/tests/preview.spec.ts`, `new:apps/preview/tests/template-operation.spec.ts`
- **Gate**: e2e
- **Decisions**: Derive operation workspaces and no-source states from the compiled catalog. Existing HTML/style templates retain render compatibility and archive identity. JSON and callback presets belong to Repeat, including validated legacy presets. Authors can prepare Repeat data while composing a regular render. Switching workspaces and hot reload preserve source, final PDF and untouched Repeat selection. Restore only preset identity after reload. Editing data or loading a template with custom data clears its preset identity. Merge opens only on user action and returns focus to that action.
- acceptance:
  - "`bun test apps/preview/tests/template-operation.spec.ts --bail` proves that the workspace derives from the catalog, all 18 render archive records stay portable, and legacy Repeat presets and custom selection retain their exact state."
  - "`bun test apps/preview/tests/capabilities.spec.ts --timeout 60000 --bail` verifies operation switching, merge focus return, and preset restoration at 1440 and 390 CSS pixels without changing source or publication."
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern "CSS hot reload preserves repeat preset identity" --timeout 60000 --bail` retains exact data and callback values, the selected identity while the selector is hidden, and the legacy custom state."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/template-operation.spec.ts @beed173
- criterion-evidence: 2 fail apps/preview/tests/capabilities.spec.ts @beed173
- criterion-evidence: 3 fail apps/preview/tests/browser.spec.ts @beed173
- ledger: {"activeMs":37058,"agent":"gpt-6.2-sol","at":"2026-12-11T16:25:11.058Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-70be4c88-S5/catalog-template-and-repeat-workspaces","wallMs":37058}
- shipped-in: `8a913c161c19`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail apps/preview/tests/template-operation.spec.ts @beed173
- criterion-evidence: 2 fail apps/preview/tests/capabilities.spec.ts @beed173
- criterion-evidence: 3 fail apps/preview/tests/browser.spec.ts @beed173
- review-log: approved by mai-code-2-flash — verified at 369d7e1be932, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 4/4: (1) 4/4 passed (2) 5/5 passed (3) 1/1 passed (4) bun run typecheck and bun run validate passed — S5 independently reviewed in G15 against latest delivery 369d7e1be932: template-operation 4/4, capabilities 5/5, hot-reload 1/1, tsc and validate.
- review-attribution: gpt-6.2-sol from commit 369d7e1be932 names refs/heads/wip/implement/gpt-6.2-sol/f-70be4c88-S6/catalog-sdk-examples-and-options (369d7e1be9329c9d3cc0cfea5fd49b9c8e5525bc), opened by mai-code-2-flash

### S6 — Prove generated Summary and public options follow the capability source of truth
- **Status**: done
- **DependsOn**: [S4, S5, S3]
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `new:apps/preview/src/client/capability-options.ui.ts`, `apps/preview/src/client/components/image-optimization.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/image-optimization.model.ts`, `apps/preview/src/client/image-optimization.ui.ts`, `new:apps/preview/src/client/operation-sdk-example.ui.ts`, `apps/preview/src/client/styles/components/_templates.scss`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/tests/capabilities.spec.ts`, `new:apps/preview/tests/capability-options.spec.ts`, `docs/planning/03-api-contract.md`, `docs/planning/07-preview.md`, `new:libs/capabilities/sdk-operation-examples.service.spec.ts`, `new:libs/capabilities/sdk-operation-examples.service.ts`
- **Gate**: e2e
- **Decisions**: Reuse the shared render source generator for exact inline and split-file exports. Use compiled capability descriptors and result kinds for local non-render SDK examples. Source code is copied exactly, with local sample paths, and its selection leaves the publication unchanged. Schema defaults and limits drive image options, and hidden options retain the selected values.
- acceptance:
  - "`bun test apps/preview/tests/capabilities.spec.ts libs/capabilities/sdk-operation-examples.service.spec.ts --timeout 60000 --bail` proves that choosing a PDF operation and SDK copies the exact example, shows only supported languages and preserves source and publication at 1440 and 390 CSS pixels."
  - "`bun test apps/preview/tests/capability-options.spec.ts apps/preview/tests/document-state.spec.ts --bail` proves schema-owned options, preserved quality and exact omitted versus explicit image policy."
  - "`bun test apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-media.spec.ts --bail` proves the shared exact split-file render sources. Typecheck and the declared project gate pass."
- criterion-evidence: 1 fail apps/preview/tests/capabilities.spec.ts @5248390
- criterion-evidence: 2 fail apps/preview/tests/capability-options.spec.ts @5248390
- criterion-evidence: 3 fail apps/preview/tests/sdk-language-files.spec.ts @5248390
- ledger: {"activeMs":31685,"agent":"gpt-6.2-sol","at":"2026-12-11T16:26:42.685Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-70be4c88-S6/catalog-sdk-examples-and-options","wallMs":31685}
- shipped-in: `5248390454b0`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-41d4e6de
- criterion-evidence: 1 fail apps/preview/tests/capabilities.spec.ts @5248390
- criterion-evidence: 2 fail apps/preview/tests/capability-options.spec.ts @5248390
- criterion-evidence: 3 fail apps/preview/tests/sdk-language-files.spec.ts @5248390
- review-log: requested_changes by mai-code-2-flash — S6 changes in G15: capabilities/sdk examples 10/10 and capability options/document state 28/28 pass; split-file TypeScript typecheck timeout blocks the final package gate.; unmet: `bun test apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-media.spec.ts --bail` proves the shared exact split-file render sources. Typecheck and the declared project gate pass. => sdk-language/media pair passed 16 runnable tests before the TypeScript file-entry typecheck timed out at 5 seconds; standalone bun x tsc --noEmit and bun run validate passed
- review-attribution: gpt-6.2-sol from merge: land refs/heads/wip/implement/gpt-6.2-sol/f-70be4c88-S6/catalog-sdk-examples-and-options on develop (refs/heads/wip/implement/gpt-6.2-sol/f-70be4c88-S6/catalog-sdk-examples-and-options) (5248390454b0211b505b6150f500940034faeaea), opened by mai-code-2-flash

## acceptance

- `cd product/yampdf/core && cargo test --release --test capability_catalog_spec -- --test-threads=1` exits 0 and every operation in job.schema.json has one non-deprecated capability entry with exact required/optional fields, supported input kinds, examples and stable diagnostic vocabulary.
- `cd product/yampdf/core && cargo test --release --test worker_capabilities_spec -- --test-threads=1` exits 0 and the capabilities worker operation returns one versioned catalog without launching the render engine, reading temporary files or changing existing operation responses.
- `cd product/yampdf/core && cargo test --release --test worker_capabilities_spec -- --test-threads=1` exits 0 and a synthetic added operation/schema field appears automatically while an undeclared/dangling operation fails the catalog check.
- `bun run validate` exits 0 and capability schema, registry, job schema and worker tests agree.
- `bun tools/scripts/capabilities/compile-capabilities.script.ts --check` exits 0 and compiles core operations plus every binding capability descriptor in bindings/ into one deterministic catalog.
- `bun test tools/scripts/capabilities/capabilities.spec.ts --bail` exits 0 and a synthetic new binding folder with one valid capability.json appears automatically with its language, entrypoint, setup and export names without editing a central language list.
- `bun test tools/scripts/capabilities/capabilities.spec.ts --bail` exits 0 and a descriptor that names a missing exported SDK function, unsupported operation or undeclared language MIME/text mode fails with the exact binding and field.
- `bun run validate` exits 0 and every checked-in binding is represented exactly once.
- `bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 and `/api/capabilities` returns the exact compiled catalog while the Preview renders operation groups and supported language choices from it with no hardcoded render/merge/compose operation array.
- `bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 and a synthetic catalog operation appears in its own workspace group, shows required/optional fields and produces a correct neutral job without a Preview source edit.
- `bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves operation/template groups, tabs, focus and controls do not overlap in brand/light/dark themes.
- `bunx tsc --noEmit` exits 0.
- The authoring and metadata tests verify schema-driven field options and explicit defaults, no fabricated options, and a synthetic field discovered without a Preview property list.
- At 1440 and 390 widths, opening the Inputs reference remains within the viewport; Control+Space opens the callback suggestion list, selecting an item inserts at the caret and restores focus, and C mode hides callback suggestions.
- The existing Preview projection tests prove Bun, Python and PHP syntax validation shares the fourth argument and preserve real output, cancellation, isolation and consent across runtimes.
- Strict TypeScript and the declared project validation pass.
- `bun test apps/preview/tests/template-operation.spec.ts --bail` proves that the workspace derives from the catalog, all 18 render archive records stay portable, and legacy Repeat presets and custom selection retain their exact state.
- `bun test apps/preview/tests/capabilities.spec.ts --timeout 60000 --bail` verifies operation switching, merge focus return, and preset restoration at 1440 and 390 CSS pixels without changing source or publication.
- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern "CSS hot reload preserves repeat preset identity" --timeout 60000 --bail` retains exact data and callback values, the selected identity while the selector is hidden, and the legacy custom state.
- `bun run typecheck` and `bun run validate` pass.
- `bun test apps/preview/tests/capabilities.spec.ts libs/capabilities/sdk-operation-examples.service.spec.ts --timeout 60000 --bail` proves that choosing a PDF operation and SDK copies the exact example, shows only supported languages and preserves source and publication at 1440 and 390 CSS pixels.
- `bun test apps/preview/tests/capability-options.spec.ts apps/preview/tests/document-state.spec.ts --bail` proves schema-owned options, preserved quality and exact omitted versus explicit image policy.
- `bun test apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-media.spec.ts --bail` proves the shared exact split-file render sources. Typecheck and the declared project gate pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-10T13:02:34.921Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/f-70be4c88-all/preview-capability-source-of-truth"}
