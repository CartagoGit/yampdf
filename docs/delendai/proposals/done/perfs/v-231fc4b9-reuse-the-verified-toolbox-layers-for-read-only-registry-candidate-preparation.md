---
id: v-231fc4b9
title: "Reuse the verified toolbox layers for read-only registry candidate preparation"
kind: perf
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T02:47:23.271Z
shipped-in:
  - "f4f62735761214991acb292a7bb6849c9d341b18"
---

# v-231fc4b9 — Reuse the verified toolbox layers for read-only registry candidate preparation

## goal

Shorten exact candidate preparation without changing the certified source, offline checks, or trust boundary of publication jobs.

## why

In GitHub run 52434231430 the exact Rust archive and receipt took 242 seconds in one step, including 198.472 seconds building the historical toolbox. Promotion verification took 8 seconds. The independent Python, Java, and .NET lanes each compiled the standard toolbox again.

## non-goals

- Changing approval, registry writes, an archive or its provenance admission, the dependency seed, or offline consumer verification.
- Using shared cache inputs in token-bearing workflows or in release-orchestrated candidate jobs that feed automatic publication.

## slices

- global_gate: none

### S1 — Reuse exact toolbox layers in manual read-only staging
- **Status**: done
- **Files**: `.github/actions/build-toolbox/action.yml`, `.github/workflows/registry-candidate.yml`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`
- **Gate**: type
- **Decisions**: Keep the certified checkout as the build source. Share the existing digest input set and hash the actual certified checkout for a cache key; do not hash the workflow control checkout as a proxy. Use only a read-only cache restore from the canonical writer. Require exact checkout and compatible historical helper before restoring; cold fallback on mismatched inputs, missing helper support, missing cache, or restoration failure. Every workflow-call route retains the current cold build.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun test tools/scripts/package/registry-publication-workflows.spec.ts`, `bun run typecheck` and `bun run validate`; prove read-only dispatch eligibility, exact candidate checkout, cold fallback, and unchanged workflow-call behavior."
  - "Use `gh run view 52434231430 --log` as the cold baseline. Compare the same Rust package version and promotion in a repeat workflow-dispatch run with cache restore, exact receipt and archive checksum, and offline verification. Record cold behavior separately if the previous source inputs have no compatible cache entry."
- shipped-in: `f4f627357612`
- ledger: {"activeMs":100269,"agent":"gpt-6.2-sol","at":"2026-12-29T02:53:34.269Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-231fc4b9-S1/reuse-the-verified-toolbox-layers-for-read-only","wallMs":100269}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/registry-publication-workflows.spec.ts @0ba3465
- review-log: approved by gpt-6-luna — verified at f4f627357612, validate exit 0 and tests 56/57 claimed, no recorded run cited; acceptance 2/2: (1) Ran all four checks: workflow audit PASS, registry-publication-workflows.spec.ts 56 passed/1 pre-existing skip/0 failed, typecheck exit 0, validate PASS. Workf… (2) Compared successful cold baseline run 52434231430/job 162201139095 with successful workflow_dispatch repeat 52436725389/job 162209556041 (same core/v0.18.0 tag… — Independently reviewed exact candidate f4f62735761214991acb292a7bb6849c9d341b18. Workflow audit/specs, typecheck and validate pass. Exact repeat dispatch 52436725389 restored cache on the certified detached candidate, skipped the cold orchestration build, and completed offline receipt/archive verification with the same SHA as the cold baseline. No hosted run or registry action was triggered.

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts`, `bun test tools/scripts/package/registry-publication-workflows.spec.ts`, `bun run typecheck` and `bun run validate`; prove read-only dispatch eligibility, exact candidate checkout, cold fallback, and unchanged workflow-call behavior.
- Use `gh run view 52434231430 --log` as the cold baseline. Compare the same Rust package version and promotion in a repeat workflow-dispatch run with cache restore, exact receipt and archive checksum, and offline verification. Record cold behavior separately if the previous source inputs have no compatible cache entry.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T02:47:31.677Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-231fc4b9-all/work"}
