---
id: f-2046601a
title: "f-4f76e795 S5 follow-up: Reconstruct separate-file Summary without job.json"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-14
follows: f-4f76e795 S5
shipped-in:
  - "6586b6564fc3"
---

# f-2046601a — f-4f76e795 S5 follow-up: Reconstruct separate-file Summary without job.json

## goal

Meet the criteria mai-code-2-flash found unmet in f-4f76e795 S5:

- `bun test apps/preview/tests/summary-files.spec.ts apps/preview/tests/summary-c-files.spec.ts apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-truth.spec.ts --bail` proves generated TS/JS, PHP, Python, C and browser modes reconstruct exact neutral jobs, including interleaved batches, nested data, ordered stylesheet slots, Unicode, BOM/CRLF and empty-source omission.: The command bails at its first executed file: sdk-language-files.spec.ts test 1 "both real interpreters reconstruct heterogeneous batches and repeat data exactly" fails with "php generated entrypoint failed: [IO_ERROR] worker: worker exit 1: KeyError: YAMPDF_CAPTURE" — the fake-worker cannot see YAMPDF_CAPTURE because Client.php workerEnvironment() (added by 459b91ed4, f-394a0b10 S1 published-sdk-security-policy, landed 06:10 today) forwards only WorkerEnvironmentConstant WORKER_KEYS plus DEVELOPMENT_KEYS, and neither list contains the test-only capture variable. The PHP reconstruction behavior itself is unreachable until this slices transport test is reconciled with the landed restricted-environment policy (route the capture through an allowed development channel, or restructure the harness). The other three files never ran because of the bail.

## why

The review of f-4f76e795 S5 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-4f76e795: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Reconstruct separate-file Summary without job.json
- **Status**: done
- **Files**: `apps/preview/package.json`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/sdk-files.ui.ts`, `apps/preview/src/client/styles/components/_summary.scss`, `new:apps/preview/src/features/summary/project-archive.service.ts`, `apps/preview/src/features/summary/summary-feature.service.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/editor.spec.ts`, `new:apps/preview/tests/sdk-language-files.spec.ts`, `apps/preview/tests/sdk-media.spec.ts`, `apps/preview/tests/sdk-truth.spec.ts`, `new:apps/preview/tests/summary-c-files.spec.ts`, `new:apps/preview/tests/summary-files.spec.ts`, `bun.lock`, `new:libs/capabilities/sdk-c-source.service.ts`, `libs/capabilities/sdk-source.registry.ts`, `product/yampdf/bindings/php/README.md`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/python/README.md`, `product/yampdf/bindings/python/src/yampdf/__init__.py`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/network-contract.spec.ts`, `product/yampdf/core/include/yampdf.h`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/summary-files.spec.ts apps/preview/tests/summary-c-files.spec.ts apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-truth.spec.ts --bail` proves generated TS/JS, PHP, Python, C and browser modes reconstruct exact neutral jobs, including interleaved batches, nested data, ordered stylesheet slots, Unicode, BOM/CRLF and empty-source omission. — proven by apps/preview/tests/browser.spec.ts, apps/preview/tests/editor.spec.ts, apps/preview/tests/sdk-language-files.spec.ts, apps/preview/tests/sdk-media.spec.ts, apps/preview/tests/sdk-truth.spec.ts, apps/preview/tests/summary-c-files.spec.ts, apps/preview/tests/summary-files.spec.ts, product/yampdf/bindings/ts/test/network-contract.spec.ts"
- shipped-in: `6586b6564fc3`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 6586b6564fc3, validate exit 0 and tests 19/19 claimed, no recorded run cited; acceptance 1/1: (1) exact required four-file suite passed 19/19 with 202 assertions; TS/JS, PHP, Python, C and browser modes reconstruct exact neutral jobs including heterogeneous… — Independent gpt-5.6-luna review in G57. Exact fixed source 6586b6564fc3 reviewed; fresh literal suite and validate passed. Approval scoped to f-2046601a S1; no release certification claim.

## acceptance

- `bun test apps/preview/tests/summary-files.spec.ts apps/preview/tests/summary-c-files.spec.ts apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-truth.spec.ts --bail` proves generated TS/JS, PHP, Python, C and browser modes reconstruct exact neutral jobs, including interleaved batches, nested data, ordered stylesheet slots, Unicode, BOM/CRLF and empty-source omission.
