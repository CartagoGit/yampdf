---
id: x-ea8ce025
title: "Report compact source measurements for large repeated PDFs"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T17:55:07.746Z
shipped-in:
  - "bd7c8c8b7b85203da7da2ee45eaa7c286713e66f"
---

# x-ea8ce025 — Report compact source measurements for large repeated PDFs

## goal

Expose exact page dimensions and grouped counts in large sequential Preview publications without expanding all output pages.

## why

The tracked 400000-page browser fixture accepts 200000 copies with explicit opt-in, but the live number input still advertises max=100000. File-backed receipts provide the exact total and repeat geometry while boxesMm is empty. The two observations can mislead while input, viewer and download are already faithful. Follow f-e1e537b6 after its landing.

## non-goals

- Unbounded machine resources
- Reading the full repeated file in the viewer
- Building another measurement system
- Routing a selected SDK projection to a different runtime without saying so

## slices

- global_gate: none

### S1 — Expose bounded source geometry for a repeated publication
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service/large_repeat_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/large_repeat_spec.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`, `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/build.rs`, `product/yampdf/core/src/contract/job_contract.rs`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/server/local-repeat-worker.service.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/client/document-metrics.ui.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/domain/document-publication.model.ts`, `apps/preview/tests/file-publication.spec.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse shared PDF geometry logic at the parsed source, encode unique source box groups and multiplicities with an explicit bounded representation. Expose dimensions and exact totals without expanding one box per output page. Preserve old receipt handling and indicate incomplete geometry if source exceeds the metadata budget. Use the core's existing physical_box_mm for orientation, crop, rotation and units. Emit bounded groups through the worker's existing large-repeat receipt. Preserve selected PDF state and measure only the visible page window.
- acceptance:
  - "`bun test apps/preview/tests/file-publication.spec.ts --bail` proves compact, accurate mixed source-box geometry and exact page totals, including legacy receipts."
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern '400000-page file-backed preview'` proves the measurement UI shows actual CSS page dimensions without increasing transfer or rendering beyond the visible window."
- criterion-evidence: 1 fail apps/preview/tests/file-publication.spec.ts @341f9cc
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @341f9cc
- ledger: {"activeMs":1886146,"agent":"gpt-6-luna","at":"2026-12-12T19:08:49.146Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-ea8ce025-S1/report-compact-source-measurements-for-large","wallMs":3089146}
- shipped-in: `1a60cb31e216`
- criterion-evidence: 1 fail apps/preview/tests/file-publication.spec.ts @341f9cc
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @341f9cc
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail apps/preview/tests/file-publication.spec.ts @341f9cc
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @341f9cc
- criterion-evidence: 1 fail apps/preview/tests/file-publication.spec.ts @341f9cc
- criterion-evidence: 2 fail apps/preview/tests/performance.spec.ts @341f9cc
- review-log: approved by mai-code-2 — verified at bd7c8c8b7b85, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 2/2: (1) 5/5 tests passed; compact geometry, mixed repeated runs, malformed optional geometry, owned output refusal and HTTP range publication all passed. (2) 1/1 targeted test passed; 400000-page file-backed preview completed in 57.705s with 33 assertions. — Verified the delivered candidate bd7c8c8. The file-publication gate passed 5/5 and the exact 400000-page performance gate passed 1/1. The implementation reports compact exact source geometry and page totals, preserves legacy receipts, rejects caller-owned output paths, and keeps the 400000-page UI bounded. Typecheck and validate also passed.

## acceptance

- `bun test apps/preview/tests/file-publication.spec.ts --bail` proves compact, accurate mixed source-box geometry and exact page totals, including legacy receipts.
- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern '400000-page file-backed preview'` proves the measurement UI shows actual CSS page dimensions without increasing transfer or rendering beyond the visible window.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T17:55:19.976Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-ea8ce025-all/work"}
