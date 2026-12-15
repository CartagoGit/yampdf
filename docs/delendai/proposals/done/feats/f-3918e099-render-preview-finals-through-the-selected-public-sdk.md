---
id: f-3918e099
title: "Render Preview finals through the selected public SDK"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T22:30:34.913Z
shipped-in:
  - "65cb2af89aa6"
  - "3a2e795dfa90"
  - "02e500cd4efb"
---

# f-3918e099 — Render Preview finals through the selected public SDK

## goal

Allow a local Preview final to execute the selected installed public SDK against the same neutral job. Publish truthful language, runtime, operating system, architecture and engine evidence for the exact PDF that the user views or exports.

## why

The current language controls choose an authoring projection callback or copyable example. Server TS and JS run Node callbacks, and Python and PHP run their own callbacks, but these callbacks emit a neutral renderBatch for a separate Rust worker. Ordinary renders and repeated-page jobs bypass language SDK selection. The engine footer gives availability and version without the actual execution host, architecture or public SDK for the publication.
The capability work in f-70be4c88 and x-7dbae91f covers the shared catalog and examples. The earlier f-5d2411a7 language goal and current x-1bf38186 isolation boundary explain the distinction. f-900dd1f4 already generates saved SDK results for static Pages, and f-9cedc316 hands off the selected example to local Preview. None of those paths dispatches a final render through the selected public SDK. The offline archive and consumer tests in f-3a7ae6dd and f-c731a815 provide reusable package and runtime evidence.

## non-goals

- Keep one Rust rendering core and the versioned neutral job. Do not execute editable or imported SDK snippets, add a browser-native SDK, or change core PDF semantics.
- Keep rendering and SDK execution on the user's machine. Pages remains a static build with saved examples and an explicit link to an independently running local Preview. Do not deploy Pages, publish packages, or use registry credentials.
- Keep existing one-run consent for imported server projection code independent from SDK selection. Language queries and route hydration do not start a final or confer consent.
- Do not advertise unproven host, runtime, SDK, operation, large-repeat or artifact combinations. Keep the existing explicit native renderer available and preserve its file-backed large-output path.

## slices

- global_gate: none

### S1 — Certify allowlisted packaged SDK execution against the neutral job
- **Status**: done
- **Files**: `libs/capabilities/capability.model.ts`, `libs/capabilities/capability-compiler.service.ts`, `product/yampdf/bindings/capability.schema.json`, `product/yampdf/bindings/ts/capability.json`, `product/yampdf/bindings/python/capability.json`, `product/yampdf/bindings/php/capability.json`, `new:libs/capabilities/sdk-execution.model.ts`, `new:apps/preview/src/server/sdk-execution.service.ts`, `apps/preview/src/server/projection-resource.service.ts`, `new:apps/preview/tests/sdk-execution.spec.ts`
- **Gate**: e2e
- **Decisions**: Put executable support in the existing capability catalog as a distinct optional dimension, separate from projection runtimes, operation examples and transport samples. Add TS/JavaScript backed by the same published Node package entrypoint, plus Python and PHP as the first verified execution targets. Reuse the repository's offline package archive and consumer staging routines, pinned runtimes and one Docker toolbox. Validate the package installed from the exact candidate archive, with an explicit current workspace artifact mode for contributors that reports its actual source and digest. Invoke the fixed public SDK entrypoint with normalized JSON and bounded request-owned output. Reuse the sandbox's network, mount, environment, timeout, cancellation and ownership rules. Accept no user-chosen process, environment variable, package path, output path or source code. Detect missing tools, unsupported operations and incompatible packages explicitly. Measure actual package identity and version, runtime and version, OS and architecture from the executing process and verified worker/engine versions and fingerprint from the same execution. Reuse one process and provenance model for all three adapters.
- acceptance:
  - "`bun test apps/preview/tests/sdk-execution.spec.ts --bail` verifies catalog allowlists, unavailable and example-only targets, neutral transport and output caps, exact artifact and worker/engine identity validation, cancellation and cleanup, and refusal of caller-supplied executable, environment, mounts or output paths."
  - "`YAMPDF_SDK_EXECUTION_PROOF=package YAMPDF_SDK_EXECUTION_TEST_PLAN=.cache/yampdf/sdk-execution-integration/plan.json bun test apps/preview/tests/sdk-execution.spec.ts --bail` exercises actual locally built npm, Python wheel and Composer consumer artifacts through their public entrypoints with the same synthetic render and repeat inputs. Compare shared-core page count, geometry and visible raster content. Verify receipt metadata matches the actual container OS/arch, runtime/version and SDK/package version rather than the label or host Preview process. The test must distinguish an unavailable selected SDK from a successful native execution."
- criterion-evidence: 1 fail apps/preview/tests/sdk-execution.spec.ts @f363c72
- criterion-evidence: 2 fail apps/preview/tests/sdk-execution.spec.ts @f363c72
- ledger: {"activeMs":1368934,"agent":"gpt-6.2-sol","at":"2026-12-12T23:03:56.934Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-3918e099-S1/render-preview-finals-through-the-selected","wallMs":1368934}
- shipped-in: `65cb2af89aa6`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-0a6ce284
- criterion-evidence: 1 fail apps/preview/tests/sdk-execution.spec.ts @f363c72
- criterion-evidence: 2 fail apps/preview/tests/sdk-execution.spec.ts @f363c72
- review-log: requested_changes by mai-code-2-flash — S1 changes in G15: unit allowlist/execution spec 4 pass/3 skip, package integration blocked by missing plan.json.; unmet: `YAMPDF_SDK_EXECUTION_PROOF=package YAMPDF_SDK_EXECUTION_TEST_PLAN=.cache/yampdf/sdk-execution-integration/plan.json bun test apps/preview/tests/sdk-execution.spec.ts --bail` exercises actual locally built npm, Python wheel and Composer consumer artifacts through their public entrypoints with the same synthetic render and repeat inputs. Compare shared-core page count, geometry and visible raster content. Verify receipt metadata matches the actual container OS/arch, runtime/version and SDK/package version rather than the label or host Preview process. The test must distinguish an unavailable selected SDK from a successful native execution. => failed explicitly with ENOENT plan.json; package integration did not execute
- review-attribution: gpt-6.2-sol from commit 93a56683e5c3 names refs/heads/wip/implement/gpt-6.2-sol/f-3918e099-S3/render-preview-finals-through-the-selected (93a56683e5c38fada93d4f8ad4c7fada22e2aed4), opened by mai-code-2-flash

### S2 — Bind the selected SDK and its execution evidence to final publication
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/domain/document-publication.model.ts`, `apps/preview/src/client/publication-identity.model.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/server/preview-pdf.service.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/src/server/sdk-execution.service.ts`, `new:apps/preview/src/server/sdk-execution-config.service.ts`, `apps/preview/src/client/projection-adapter.ui.ts`
- **Gate**: e2e
- **Decisions**: Preserve a distinct execution selection alongside the projection runtime. Resolve a data projection to the same neutral job before dispatching its authorised render through the selected supported SDK. Preserve the existing one-run consent and bounded container ownership for server projection, including cancellation when the document, runtime or consent changes. Run supported SDK operations via the same stage/commit publication lifecycle as the explicitly selected native renderer. Bind the execution receipt to the normalized job hash, publication revision and final PDF digest before stage commit. Preserve the last successful final on unavailable SDK, unsupported operation, timeout, cancellation, stale completion and receipt mismatch. Keep newer intent, draft and range-backed file behavior intact. Extend health with the execution host OS/arch and verified renderer details without paths or credentials. Persist per-publication evidence through reload and export metadata. Expose unsupported combinations explicitly instead of silently routing to another SDK.
- acceptance:
  - "`YAMPDF_PREVIEW_SDK_TEST_MANIFEST=.cache/yampdf/sdk-execution-integration/preview-publication.json bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication' --timeout 120000 --bail` produces a final under each verified SDK, proves one-run projection consent cannot be reused or supplied by the language selection, and checks session provenance, prior-final preservation and revision fencing for failed, stale, and superseded SDK runs."
  - "`YAMPDF_PREVIEW_SDK_TEST_MANIFEST=.cache/yampdf/sdk-execution-integration/preview-publication.json bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication|file-backed repeat' --timeout 120000 --bail` proves open, download and session reference the same exact final PDF digest across reload. It preserves current native file-backed repeat use, reports unsupported SDK/operation combinations and verifies engine, worker, OS, architecture, SDK and runtime versions in the recorded result."
- criterion-evidence: 1 fail apps/preview/tests/preview.spec.ts @f2107d0
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @f2107d0
- ledger: {"activeMs":575141,"agent":"gpt-6.2-sol","at":"2026-12-12T23:27:42.141Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-3918e099-S2/render-preview-finals-through-the-selected","wallMs":1187141}
- shipped-in: `3a2e795dfa90`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-60715921
- criterion-evidence: 1 fail apps/preview/tests/preview.spec.ts @f2107d0
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @f2107d0
- review-log: requested_changes by mai-code-2-flash — S2 changes in G15: both package-publication Preview patterns are blocked by missing .cache/yampdf/sdk-execution-integration/preview-publication.json.; unmet: `YAMPDF_PREVIEW_SDK_TEST_MANIFEST=.cache/yampdf/sdk-execution-integration/preview-publication.json bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication' --timeout 120000 --bail` produces a final under each verified SDK, proves one-run projection consent cannot be reused or supplied by the language selection, and checks session provenance, prior-final preservation and revision fencing for failed, stale, and superseded SDK runs. => failed in setup: ENOENT preview-publication.json; selected-SDK final assertions did not execute; unmet: `YAMPDF_PREVIEW_SDK_TEST_MANIFEST=.cache/yampdf/sdk-execution-integration/preview-publication.json bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication|file-backed repeat' --timeout 120000 --bail` proves open, download and session reference the same exact final PDF digest across reload. It preserves current native file-backed repeat use, reports unsupported SDK/operation combinations and verifies engine, worker, OS, architecture, SDK and runtime versions in the recorded result. => failed explicitly with ENOENT preview-publication.json; reload/digest/repeat assertions did not execute
- review-attribution: gpt-6.2-sol from commit 93a56683e5c3 names refs/heads/wip/implement/gpt-6.2-sol/f-3918e099-S3/render-preview-finals-through-the-selected (93a56683e5c38fada93d4f8ad4c7fada22e2aed4), opened by mai-code-2-flash

### S3 — Show actual execution and keep the static documentation handoff honest
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/components/_summary.scss`, `apps/preview/src/features/summary/summary-feature.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/src/server/sdk-execution-config.service.ts`, `apps/preview/src/server/sdk-execution.service.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/sdk-execution.spec.ts`, `libs/capabilities/preview-link.model.ts`, `new:libs/capabilities/sdk-execution.model.ts`, `libs/capabilities/sdk-operation-examples.service.ts`, `libs/capabilities/sdk-operation-examples.service.spec.ts`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/playground.spec.ts`
- **Gate**: e2e
- **Decisions**: Use localized capability labels and canonical support state to distinguish the SDK that generated the published bytes from language examples and authoring projection runtime. Keep selection keyboard-accessible and show previous final metadata until the selected SDK produces a replacement. Display accessible engine/worker and runtime context without private paths. Continue all existing theme and reduced-motion behavior. Extend the allowlisted docs link with an optional, separate execution selection only after explicit user intent for a supported target. Preserve previous locale/theme/operation/example-only links and keep example-only language changes independent. Static Pages only shows build-time saved outputs, source and the local handoff. Selecting a handoff target never runs the SDK, grants consent or submits previously loaded source.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'selected SDK|documentation links' --timeout 120000 --bail` proves desktop and mobile EN/ES label the actual final execution, supported and unavailable selections remain distinguishable, dark/reduced-motion controls remain usable, stale previous provenance cannot be silently replaced and explicit Render is required after handoff."
  - "`bun test apps/docs/tests/playground.spec.ts --bail` proves old and new allowlisted links at /yampdf/, distinct execution and example selections, rejection of unavailable targets and malformed params, no automatic localhost/native execution and stable prebuilt outputs for the selected example."
  - "`bun run validate` passes and the integrated Preview certification verifies the current candidate before documenting its supported combinations."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @bfc4da5
- criterion-evidence: 2 fail apps/docs/tests/playground.spec.ts @bfc4da5
- ledger: {"activeMs":1200530,"agent":"gpt-6.2-sol","at":"2026-12-13T07:30:54.530Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-3918e099-S3/render-preview-finals-through-the-selected","wallMs":1200530}
- shipped-in: `02e500cd4efb`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-e10042aa
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @bfc4da5
- criterion-evidence: 2 fail apps/docs/tests/playground.spec.ts @bfc4da5
- review-log: requested_changes by mai-code-2-flash — S3 changes in G15: docs playground 5/5 and validate pass; browser selected-SDK desktop/mobile/provenance checks are skipped by the missing preview-publication.json manifest.; unmet: `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'selected SDK|documentation links' --timeout 120000 --bail` proves desktop and mobile EN/ES label the actual final execution, supported and unavailable selections remain distinguishable, dark/reduced-motion controls remain usable, stale previous provenance cannot be silently replaced and explicit Render is required after handoff. => documentation-link tests 2/2 passed; selected-SDK tests 2 skipped because preview-publication.json is missing, so viewport/provenance acceptance did not execute
- review-attribution: gpt-6.2-sol from commit 93a56683e5c3 names refs/heads/wip/implement/gpt-6.2-sol/f-3918e099-S3/render-preview-finals-through-the-selected (93a56683e5c38fada93d4f8ad4c7fada22e2aed4), opened by mai-code-2-flash

## acceptance

- `bun test apps/preview/tests/sdk-execution.spec.ts --bail` verifies catalog allowlists, unavailable and example-only targets, neutral transport and output caps, exact artifact and worker/engine identity validation, cancellation and cleanup, and refusal of caller-supplied executable, environment, mounts or output paths.
- `YAMPDF_SDK_EXECUTION_PROOF=package YAMPDF_SDK_EXECUTION_TEST_PLAN=.cache/yampdf/sdk-execution-integration/plan.json bun test apps/preview/tests/sdk-execution.spec.ts --bail` exercises actual locally built npm, Python wheel and Composer consumer artifacts through their public entrypoints with the same synthetic render and repeat inputs. Compare shared-core page count, geometry and visible raster content. Verify receipt metadata matches the actual container OS/arch, runtime/version and SDK/package version rather than the label or host Preview process. The test must distinguish an unavailable selected SDK from a successful native execution.
- `YAMPDF_PREVIEW_SDK_TEST_MANIFEST=.cache/yampdf/sdk-execution-integration/preview-publication.json bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication' --timeout 120000 --bail` produces a final under each verified SDK, proves one-run projection consent cannot be reused or supplied by the language selection, and checks session provenance, prior-final preservation and revision fencing for failed, stale, and superseded SDK runs.
- `YAMPDF_PREVIEW_SDK_TEST_MANIFEST=.cache/yampdf/sdk-execution-integration/preview-publication.json bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication|file-backed repeat' --timeout 120000 --bail` proves open, download and session reference the same exact final PDF digest across reload. It preserves current native file-backed repeat use, reports unsupported SDK/operation combinations and verifies engine, worker, OS, architecture, SDK and runtime versions in the recorded result.
- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'selected SDK|documentation links' --timeout 120000 --bail` proves desktop and mobile EN/ES label the actual final execution, supported and unavailable selections remain distinguishable, dark/reduced-motion controls remain usable, stale previous provenance cannot be silently replaced and explicit Render is required after handoff.
- `bun test apps/docs/tests/playground.spec.ts --bail` proves old and new allowlisted links at /yampdf/, distinct execution and example selections, rejection of unavailable targets and malformed params, no automatic localhost/native execution and stable prebuilt outputs for the selected example.
- `bun run validate` passes and the integrated Preview certification verifies the current candidate before documenting its supported combinations.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T22:30:40.654Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-3918e099-all/work"}
