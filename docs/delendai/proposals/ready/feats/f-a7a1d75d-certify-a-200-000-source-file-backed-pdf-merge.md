---
id: f-a7a1d75d
title: "Certify a 200,000-source file-backed PDF merge"
kind: feat
status: ready
type: proposal
track: quality
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T07:16:00.981Z
---

# f-a7a1d75d — Certify a 200,000-source file-backed PDF merge

## goal

Prove the published native worker can merge more than 150,000 distinct PDF files in realistic constrained operation with an independent semantic oracle.

## why

The published v0.29.0 native worker passed 150,000 distinct inputs and 150,000 placements of one file. The benchmark workload registry and Python oracle still hard-stop at that workload size, so there is no recorded evidence above it. A named 200,000-source scenario makes the boundary explicit and repeatable without extending any application default or conflating narrower UI tests with native input capacity.

## non-goals

- Change product defaults, memory limits or signed-document behavior.
- Infer comparative speed or a universal supported maximum from one runner.
- Run this workload on routine functional CI or report any unvalidated run as successful.

## slices

- global_gate: none

### S1 — Add declared workload and independently verify the exact released worker
- **Status**: pending
- **Files**: `libs/benchmark-contract/workload.registry.ts`, `libs/benchmark-contract/tests/workloads.spec.ts`, `tools/scripts/benchmark/file-merge-stress.service.ts`, `tools/scripts/benchmark/stress_pdf_oracle_helper.py`, `tools/scripts/benchmark/tests/runner.spec.ts`, `tools/scripts/benchmark/README.md`, `docs/delendai/proposals/ready/feats/f-a7a1d75d-certify-a-200-000-source-file-backed-pdf-merge.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test libs/benchmark-contract/tests/workloads.spec.ts tools/scripts/benchmark/tests/runner.spec.ts --bail` verifies a declared 200,000 distinct file workload, deterministic fixture identity, one canonical source count across workload generation and verifier input, and fail-closed behavior on inconsistent counts. The existing 150,000 distinct and repeated workloads retain their fixture digests."
  - "`bun tools/scripts/benchmark/run.script.ts --profile=stress --release=v0.29.0 --workload=merge-200000-distinct-file --output=OUTPUT` succeeds with the certified linux-x64-glibc worker and pinned toolbox under the existing enforced CPU/memory policy. If this replay fails, retain the exact failed phase and leave the proposal open. Compare separate fixture setup, native merge and oracle timings, RSS, versions and hashes. The independent oracle must validate PDF page count, every page's original order, geometry, rotation, direct link and editable field appearance/value before publishing a success claim. `bun run typecheck` and `delendai validate` pass."

## acceptance

- `bun test libs/benchmark-contract/tests/workloads.spec.ts tools/scripts/benchmark/tests/runner.spec.ts --bail` verifies a declared 200,000 distinct file workload, deterministic fixture identity, one canonical source count across workload generation and verifier input, and fail-closed behavior on inconsistent counts. The existing 150,000 distinct and repeated workloads retain their fixture digests.
- `bun tools/scripts/benchmark/run.script.ts --profile=stress --release=v0.29.0 --workload=merge-200000-distinct-file --output=OUTPUT` succeeds with the certified linux-x64-glibc worker and pinned toolbox under the existing enforced CPU/memory policy. If this replay fails, retain the exact failed phase and leave the proposal open. Compare separate fixture setup, native merge and oracle timings, RSS, versions and hashes. The independent oracle must validate PDF page count, every page's original order, geometry, rotation, direct link and editable field appearance/value before publishing a success claim. `bun run typecheck` and `delendai validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T07:16:08.078Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-a7a1d75d-all-G2/work"}
