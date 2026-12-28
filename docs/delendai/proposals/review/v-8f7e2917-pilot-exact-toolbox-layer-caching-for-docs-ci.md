---
id: v-8f7e2917
title: "Pilot exact toolbox layer caching for Docs CI"
kind: perf
status: review
type: proposal
track: quality
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T22:23:37.217Z
---

# v-8f7e2917 — Pilot exact toolbox layer caching for Docs CI

## goal

Reduce Docs CI toolbox build time by restoring compatible BuildKit layers and retain the current offline Playground verification and cold build fallback.

## why

The toolbox build consumed 177 seconds of 287 seconds in Docs job 162054595670. Reuse should be measured because image export and cache transfer both cost runner time.

## non-goals

- Changes to release and registry publisher jobs, Docker toolchain pins, or the offline Playground contract.
- Claiming a hosted timing improvement until comparable cold and warm runs supply evidence.

## slices

- global_gate: none

### S1 — Add a bounded toolbox layer cache pilot
- **Status**: review
- **Files**: `.github/actions/build-docs/action.yml`, `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/toolbox/toolbox.script.ts`, `new:tools/scripts/toolbox/toolbox-build.spec.ts`
- **Gate**: type
- **Decisions**: Opt in only from the canonical CI Docs suite. Reuse canonical toolbox arguments and periodically refresh mutable Docker dependencies. Use exact restore and trusted successful writes, and fall back to the original build if the optimization is unavailable.
- acceptance:
  - "Run `bun test tools/scripts/toolbox/toolbox-build.spec.ts`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`."
  - "Scenario: the canonical Docs suite has exact cache keys, trusted successful writes, pinned Docker inputs, and a cold fallback before offline Playground verification."
  - "Scenario: hosted Docs logs show restore, Docker build, layer export and upload timings when those steps run. Compare cold and warm timings when both hosted runs exist."
- shipped-in: `6f51b89b4dd6`
- ledger: {"activeMs":225662,"agent":"gpt-6.2-sol","at":"2026-12-28T22:33:39.662Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-8f7e2917-S1/pilot-exact-toolbox-layer-caching-for-docs-ci","wallMs":225662}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/toolbox/toolbox-build.spec.ts @14c0cfe

## acceptance

- Run `bun test tools/scripts/toolbox/toolbox-build.spec.ts`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`.
- Scenario: the canonical Docs suite has exact cache keys, trusted successful writes, pinned Docker inputs, and a cold fallback before offline Playground verification.
- Scenario: hosted Docs logs show restore, Docker build, layer export and upload timings when those steps run. Compare cold and warm timings when both hosted runs exist.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T22:23:46.320Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-8f7e2917-all/docs-toolbox-layer-cache"}
