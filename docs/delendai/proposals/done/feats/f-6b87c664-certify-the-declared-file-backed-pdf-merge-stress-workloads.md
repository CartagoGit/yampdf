---
id: f-6b87c664
title: "Certify the declared file-backed PDF merge stress workloads"
kind: feat
status: done
type: proposal
track: benchmarks
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:36:29.141Z
shipped-in:
  - "058faec18"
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
- **Status**: done
- **Files**: `libs/benchmark-contract/workload.registry.ts`, `tools/scripts/benchmark/run.script.ts`, `tools/scripts/benchmark/benchmark.service.ts`, `tools/scripts/benchmark/tests/runner.spec.ts`, `tools/scripts/benchmark/README.md`, `tools/scripts/benchmark-artifacts/provenance.service.ts`, `new:tools/scripts/benchmark/file-merge-stress.service.ts`, `new:tools/scripts/benchmark/stress_pdf_oracle_helper.py`
- **Gate**: type
- **Decisions**: Reuse the existing workload identities and stageWorkerRelease provenance. Extend the single synthetic PDF writer and keep native file stress execution separate from paired comparisons. Materialize distinct inputs in bucketed directories and send repeated placements of one physical source. Apply bounded disk and process budgets, preserve the ordered corpus digest, and measure only the worker. Verify page geometry and rotation, ordered text, explicit page links and independent editable text fields with toolbox qpdf, Poppler and the pinned pypdf parser. x-04b1afaf is the core prerequisite; do not certify a release before both exact 150,000-input workload receipts pass.
- acceptance:
  - "`bun test tools/scripts/benchmark/tests/runner.spec.ts --bail` proves that file-backed stress admission rejects a mismatched release, corpus or unsupported verification, and validates distinct and repeated inputs separately."
  - "`bun tools/scripts/benchmark/run.script.ts --profile=stress --help` documents the exact worker and provenance inputs for opt-in file stress execution. The proposal's evidence records both full 150,000-input workloads and their independent semantic checks on the declared platform."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `7089596b02cb`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 058faec18, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 3/3: (1) 20 tests and 129 assertions passed. (2) Help output and proposal evidence document both 150000 workloads and independent oracles. (3) Both commands exited 0. — Independent Luna review of exact 058faec18.

## acceptance

- `bun test tools/scripts/benchmark/tests/runner.spec.ts --bail` proves that file-backed stress admission rejects a mismatched release, corpus or unsupported verification, and validates distinct and repeated inputs separately.
- `bun tools/scripts/benchmark/run.script.ts --profile=stress --help` documents the exact worker and provenance inputs for opt-in file stress execution. The proposal's evidence records both full 150,000-input workloads and their independent semantic checks on the declared platform.
- `bun run typecheck` and `bun run validate` pass.

## Implementation evidence

The stress CLI lists all six declared workloads before attempting release admission. The focused runner suite passed 20 tests. It checks release and worker identity rejection, ordered corpus materialization and the independent distinct and repeated workload selection.

The public [v0.29.0 worker](https://github.com/CartagoGit/yampdf/releases/tag/v0.29.0) completed both full workloads on Linux x64 glibc. The annotated tag resolves to `576fd38866553fbbf3cbfca8ae78238ef88fb3a7` and identifies core `0.11.3`. The admitted worker SHA-256 is `3662a74fe079516b643f91366357fbc7b2f482f63fec458f9fc0897b16e62564`. The worker asset manifest SHA-256 is `ed664a0ebaa6ecc5e183f3b82520118ac13ac320b56ac6ed3a38631226d89209`. Release checksums and all target build receipts matched the asset manifest.

| Workload | Physical files | Setup wall | Worker elapsed | Worker peak RSS | Oracle elapsed |
|---|---:|---:|---:|---:|---:|
| `merge-150000-distinct-file` | 150,000 | 38.032 s | 9.979 s | 73,720 KiB | 126.245 s |
| `merge-150000-repeated-file` | 1 | 5.308 s | 11.285 s | 73,968 KiB | 131.928 s |

Both receipts record 150,000 ordered logical inputs and 150,000 verified pages. qpdf 11.3.0 confirmed page count and strict pypdf 7.3.1 checked page geometry, rotation, ordered text, direct link destinations and distinct editable text fields across every placement. Each container had one CPU. The worker had 1 GiB and the oracle had 2 GiB. Input directories and containers were removed after use. The v0.27.0 negative control passed provenance admission and the merge, then failed the semantic check because its output lacked the registered AcroForm.

The ordered corpus SHA-256 values are `d997aca9c168f7eb95f37fe96a7d7a503803c8f91dc2b67bf5d5a8bdb994e947` for distinct inputs and `9622ab2bd74e38a70ef33748a324f561b784e0f4e8ad91e0d0b3d05ec28997b3` for repeated inputs. The independently rehashed output SHA-256 values are `85767c2ce15214b0667d58d61f2c5953e3f2d800de372115adef09335a8db718` and `fce79b8fc14060641acb180adfe6a07ecbc614bbe25450a37ad8a2a11d9ca16a` respectively. The full local receipts are retained under the ignored `.cache/yampdf/checkpoints/release-0.29.0/f6-published-worker-audit/v0.29-official-pbfBIr/` directory.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T22:36:38.274Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-6b87c664-all-G2/certify-file-merge-stress"}
