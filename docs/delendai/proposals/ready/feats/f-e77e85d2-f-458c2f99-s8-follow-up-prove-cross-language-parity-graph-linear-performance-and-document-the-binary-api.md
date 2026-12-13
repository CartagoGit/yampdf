---
id: f-e77e85d2
title: "f-458c2f99 S8 follow-up: Prove cross-language parity, graph-linear performance and document the binary API"
kind: feat
status: ready
type: proposal
track: pdf
date: 2026-12-13
follows: f-458c2f99 S8
---

# f-e77e85d2 — f-458c2f99 S8 follow-up: Prove cross-language parity, graph-linear performance and document the binary API

## goal

Meet the criteria mai-code-2-flash found unmet in f-458c2f99 S8:

- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bun test product/yampdf/bindings/ts --bail` exits 0, `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and `bun run validate` exits 0.: binding script passed and validate passed, but the TS binding suite failed because orphanEnginePidsForScope could not read /proc/<pid>/environ (EACCES); the aggregate browser/preview gate is also blocked by known 90-second 1440px browser and 5-second preview typecheck timeouts

## why

The review of f-458c2f99 S8 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-458c2f99: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Prove cross-language parity, graph-linear performance and document the binary API
- **Status**: pending
- **Files**: `new:product/yampdf/core/tests/merge_binary_performance_spec.rs`, `new:apps/preview/tests/merge-performance.spec.ts`, `docs/planning/03-api-contract.md`, `docs/planning/07-preview.md`, `docs/quality.md`, `product/yampdf/core/README.md`, `product/yampdf/bindings/README.md`, `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/contract/capability.registry.json`, `product/yampdf/core/tests/worker_contract_spec.rs`, `new:tools/scripts/bindings/parity-cross-binding.script.ts`, `tools/scripts/bindings/test-bindings.script.ts`, `.github/workflows/pr.yml`, `apps/preview/src/server/preview.script.ts`, `product/yampdf/bindings/ts/src/client.service.ts`, `new:apps/preview/tests/devtools-browser.helper.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bun test product/yampdf/bindings/ts --bail` exits 0, `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and `bun run validate` exits 0. — proven by apps/preview/tests/merge-performance.spec.ts, apps/preview/tests/performance.spec.ts"

## acceptance

- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bun test product/yampdf/bindings/ts --bail` exits 0, `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and `bun run validate` exits 0.
