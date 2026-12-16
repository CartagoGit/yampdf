---
id: f-a7a1d75d
title: "Certify a 200,000-source file-backed PDF merge"
kind: feat
status: done
type: proposal
track: quality
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T07:16:00.981Z
shipped-in:
  - "324812e651a97ecc14c80b9c5841aefe17e32479"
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
- **Status**: done
- **Files**: `libs/benchmark-contract/workload.registry.ts`, `libs/benchmark-contract/tests/workloads.spec.ts`, `tools/scripts/benchmark/file-merge-stress.service.ts`, `tools/scripts/benchmark/stress_pdf_oracle_helper.py`, `tools/scripts/benchmark/tests/runner.spec.ts`, `tools/scripts/benchmark/README.md`, `docs/delendai/proposals/done/feats/f-a7a1d75d-certify-a-200-000-source-file-backed-pdf-merge.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test libs/benchmark-contract/tests/workloads.spec.ts tools/scripts/benchmark/tests/runner.spec.ts --bail` verifies a declared 200,000 distinct file workload, deterministic fixture identity, one canonical source count across workload generation and verifier input, and fail-closed behavior on inconsistent counts. The existing 150,000 distinct and repeated workloads retain their fixture digests."
  - "`bun tools/scripts/benchmark/run.script.ts --profile=stress --release=v0.29.0 --workload=merge-200000-distinct-file --output=OUTPUT` succeeds with the certified linux-x64-glibc worker and pinned toolbox under the existing enforced CPU/memory policy. If this replay fails, retain the exact failed phase and leave the proposal open. Compare separate fixture setup, native merge and oracle timings, RSS, versions and hashes. The independent oracle must validate PDF page count, every page's original order, geometry, rotation, direct link and editable field appearance/value before publishing a success claim. `bun run typecheck` and `delendai validate` pass."
- shipped-in: `f8a202b243f8`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 324812e651a9, validate exit 0 and tests 27/27 claimed, no recorded run cited; acceptance 2/2: (1) Locally in the returned mai-code-2-flash worktree with Bun 1.4.5: 27 passed, 0 failed, 191 expect() calls, exit 0; it verifies the declared workload, canonical… (2) I did not run the extra full 200,000 replay. The retained receipt for run 5b16d247-d45f-4ee4-8990-b7ea0a171951 at .cache/yampdf/checkpoints/release-0.29.0/nati… — Approved S1 for exact first-parent delivery 324812e651a97ecc14c80b9c5841aefe17e32479 using the returned mai-code-2-flash worktree. Retained native proof and hashes match; no extra full replay was executed.

## acceptance

- `bun test libs/benchmark-contract/tests/workloads.spec.ts tools/scripts/benchmark/tests/runner.spec.ts --bail` verifies a declared 200,000 distinct file workload, deterministic fixture identity, one canonical source count across workload generation and verifier input, and fail-closed behavior on inconsistent counts. The existing 150,000 distinct and repeated workloads retain their fixture digests.
- `bun tools/scripts/benchmark/run.script.ts --profile=stress --release=v0.29.0 --workload=merge-200000-distinct-file --output=OUTPUT` succeeds with the certified linux-x64-glibc worker and pinned toolbox under the existing enforced CPU/memory policy. If this replay fails, retain the exact failed phase and leave the proposal open. Compare separate fixture setup, native merge and oracle timings, RSS, versions and hashes. The independent oracle must validate PDF page count, every page's original order, geometry, rotation, direct link and editable field appearance/value before publishing a success claim. `bun run typecheck` and `delendai validate` pass.


## Verified replay evidence

The exact v0.29.0 Linux x64 glibc replay completed with `status: validated` on 2026-12-15. It verifies only this workload on this worker, toolbox, and host; it does not change application limits or establish a universal maximum.

- Durable run directory: `/home/cartago/_projects/yampdf/.cache/yampdf/checkpoints/release-0.29.0/native-200000-distinct-f8a202b24`; run ID `5b16d247-d45f-4ee4-8990-b7ea0a171951`.
- Summary SHA-256: `e9e88b1b1833e4a0235e124b59c78300a660a8de9ab54e9a035c116c81c0e8e1`.
- Released worker: project tag `v0.29.0`, revision `576fd38866553fbbf3cbfca8ae78238ef88fb3a7`, core `0.11.3`, `linux-x64-glibc`; worker SHA-256 `3662a74fe079516b643f91366357fbc7b2f482f63fec458f9fc0897b16e62564`, worker manifest SHA-256 `ed664a0ebaa6ecc5e183f3b82520118ac13ac320b56ac6ed3a38631226d89209`.
- Workload identity: 200,000 unique input files; workload digest `sha256:0c87a5a52d851a59436f9e68c76081089197c981285fbee091bf99b98f15ae9e`; semantics digest `sha256:1d41bc55e6026c14213d72d4913fbb6ead78ffbe1dab8e4226dd1468a978d056`; ordered corpus SHA-256 `8a765a9af7746d48744177ba2740b91252db7c3946b9cbffe59a45c97ae40b8a` (262,350,000 logical and physical bytes).
- Pinned toolbox image ID: `sha256:979345de3af32d9d45e8984000d8658f25ad6841558e28f7a83103d404ffa92c`. Enforced worker/oracle memory limits were 1 GiB/2 GiB with one CPU.
- Setup: 36.398 s. Native worker: 48.394 s reported, 50.227 s invocation wall, 96,052 KiB peak RSS, 24.140 s CPU. Output: 207,023,425 bytes, SHA-256 `e48f5a04e47c4e4b80ba8127143c086d1f78067f3fdc12682e8cdc7bf8c21aeb`.
- Independent oracle: qpdf `11.3.0` reported exactly 200,000 pages (5.290 s); pypdf `7.3.1` verified all 200,000 pages (174.984 s, peak cgroup memory 555,683,840 bytes), including order, geometry, rotation, direct links, and editable field appearance/value. Oracle invocation wall was 176.168 s. The recorded text mode was pypdf content-stream inspection; Poppler was not used.

The retained run directory contains the summary, request, expectations, output PDF, and worker/manifest. The summary SHA above binds the measured phases and exact artifact identities. Focused workload/runner tests passed 27 tests and 191 assertions; `bun run typecheck`, `bun run validate`, and `git diff --check` passed on the implementation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T07:16:08.078Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-a7a1d75d-all-G2/work"}
