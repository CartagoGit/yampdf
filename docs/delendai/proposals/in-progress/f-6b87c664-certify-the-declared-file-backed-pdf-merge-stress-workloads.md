---
id: f-6b87c664
title: "Certify the declared file-backed PDF merge stress workloads"
kind: feat
status: in-progress
type: proposal
track: benchmarks
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:36:29.141Z
---

# f-6b87c664 — Certify the declared file-backed PDF merge stress workloads

## goal

Make the existing distinct and repeated large file-backed merge workloads executable with reproducible input bytes, independently verified output, and exact worker provenance.

## why

The current benchmark runner rejects non-smoke profiles even though the contract declares large file-backed inputs. An independent native-capacity probe succeeded on Linux x64 for 150,000 distinct single-page text PDFs with the published v0.27.0 worker, core 0.11.2. Poppler validated every ordered input marker and qpdf validated the output. This probe does not cover the contract's link and form semantics or compare any competing library.

## non-goals

- No changes to the native merge limit based solely on a synthetic sample.
- No public comparator or support claims for workloads that have not passed identical input and evidence checks.

## slices

- global_gate: none

### S1 — Run exact file-backed stress cases and verify all declared semantics
- **Status**: pending
- **Files**: `libs/benchmark-contract/workload.registry.ts`, `tools/scripts/benchmark/run.script.ts`, `tools/scripts/benchmark/benchmark.service.ts`, `tools/scripts/benchmark/tests/runner.spec.ts`, `tools/scripts/benchmark/README.md`, `tools/scripts/benchmark-artifacts/provenance.service.ts`, `new:tools/scripts/benchmark/file-merge-stress.service.ts`, `new:tools/scripts/benchmark/stress_pdf_oracle_helper.py`
- **Gate**: type
- **Decisions**: Reuse the existing workload identities and stageWorkerRelease provenance. Extend the single synthetic PDF writer and keep native file stress execution separate from paired comparisons. Materialize distinct inputs in bucketed directories and send repeated placements of one physical source. Apply bounded disk and process budgets, preserve the ordered corpus digest, and measure only the worker. Verify page geometry and rotation, ordered text, explicit page links and independent editable text fields with toolbox qpdf, Poppler and the pinned pypdf parser. x-04b1afaf is the core prerequisite; do not certify a release before both exact 150,000-input workload receipts pass.
- acceptance:
  - "`bun test tools/scripts/benchmark/tests/runner.spec.ts --bail` proves that file-backed stress admission rejects a mismatched release, corpus or unsupported verification, and validates distinct and repeated inputs separately."
  - "`bun tools/scripts/benchmark/run.script.ts --profile=stress --help` documents the exact worker and provenance inputs for opt-in file stress execution. The proposal's evidence records both full 150,000-input workloads and their independent semantic checks on the declared platform."
  - "`bun run typecheck` and `bun run validate` pass."

## acceptance

- `bun test tools/scripts/benchmark/tests/runner.spec.ts --bail` proves that file-backed stress admission rejects a mismatched release, corpus or unsupported verification, and validates distinct and repeated inputs separately.
- `bun tools/scripts/benchmark/run.script.ts --profile=stress --help` documents the exact worker and provenance inputs for opt-in file stress execution. The proposal's evidence records both full 150,000-input workloads and their independent semantic checks on the declared platform.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T22:36:38.274Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-6b87c664-all-G2/certify-file-merge-stress"}
