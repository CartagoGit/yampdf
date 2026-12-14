---
id: f-60715921
title: "f-3918e099 S2 follow-up: Bind the selected SDK and its execution evidence to final publication"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-13
follows: f-3918e099 S2
---

# f-60715921 — f-3918e099 S2 follow-up: Bind the selected SDK and its execution evidence to final publication

## goal

Meet the criteria mai-code-2-flash found unmet in f-3918e099 S2:

- `YAMPDF_PREVIEW_SDK_TEST_MANIFEST=.cache/yampdf/sdk-execution-integration/preview-publication.json bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication' --timeout 120000 --bail` produces a final under each verified SDK, proves one-run projection consent cannot be reused or supplied by the language selection, and checks session provenance, prior-final preservation and revision fencing for failed, stale, and superseded SDK runs.: failed in setup: ENOENT preview-publication.json; selected-SDK final assertions did not execute
- `YAMPDF_PREVIEW_SDK_TEST_MANIFEST=.cache/yampdf/sdk-execution-integration/preview-publication.json bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication|file-backed repeat' --timeout 120000 --bail` proves open, download and session reference the same exact final PDF digest across reload. It preserves current native file-backed repeat use, reports unsupported SDK/operation combinations and verifies engine, worker, OS, architecture, SDK and runtime versions in the recorded result.: failed explicitly with ENOENT preview-publication.json; reload/digest/repeat assertions did not execute

## why

The review of f-3918e099 S2 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-3918e099: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Bind the selected SDK and its execution evidence to final publication
- **Status**: review
- **Files**: `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/domain/document-publication.model.ts`, `apps/preview/src/client/publication-identity.model.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/server/preview-pdf.service.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/src/server/sdk-execution.service.ts`, `new:apps/preview/src/server/sdk-execution-config.service.ts`, `apps/preview/src/client/projection-adapter.ui.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`YAMPDF_PREVIEW_SDK_TEST_MANIFEST=.cache/yampdf/sdk-execution-integration/preview-publication.json bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication' --timeout 120000 --bail` produces a final under each verified SDK, proves one-run projection consent cannot be reused or supplied by the language selection, and checks session provenance, prior-final preservation and revision fencing for failed, stale, and superseded SDK runs. — proven by apps/preview/tests/preview.spec.ts"
  - "`YAMPDF_PREVIEW_SDK_TEST_MANIFEST=.cache/yampdf/sdk-execution-integration/preview-publication.json bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication|file-backed repeat' --timeout 120000 --bail` proves open, download and session reference the same exact final PDF digest across reload. It preserves current native file-backed repeat use, reports unsupported SDK/operation combinations and verifies engine, worker, OS, architecture, SDK and runtime versions in the recorded result. — proven by apps/preview/tests/preview.spec.ts"
- shipped-in: `3a2e795dfa90`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `YAMPDF_PREVIEW_SDK_TEST_MANIFEST=.cache/yampdf/sdk-execution-integration/preview-publication.json bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication' --timeout 120000 --bail` produces a final under each verified SDK, proves one-run projection consent cannot be reused or supplied by the language selection, and checks session provenance, prior-final preservation and revision fencing for failed, stale, and superseded SDK runs.
- `YAMPDF_PREVIEW_SDK_TEST_MANIFEST=.cache/yampdf/sdk-execution-integration/preview-publication.json bun test apps/preview/tests/preview.spec.ts --test-name-pattern 'selected SDK publication|file-backed repeat' --timeout 120000 --bail` proves open, download and session reference the same exact final PDF digest across reload. It preserves current native file-backed repeat use, reports unsupported SDK/operation combinations and verifies engine, worker, OS, architecture, SDK and runtime versions in the recorded result.
