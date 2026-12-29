---
id: v-ad0fa6cd
title: "Reuse pinned toolbox layers across local GitHub certification jobs"
kind: perf
status: review
type: proposal
track: quality
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T00:45:56.875Z
---

# v-ad0fa6cd — Reuse pinned toolbox layers across local GitHub certification jobs

## goal

Factor the measured Docs toolbox cache into one shared action for read-only hosted certification jobs.

## why

Docs measured 177.441 seconds cold versus 18.369 seconds to restore plus 32.704 seconds to build. Preview and bindings currently build the same toolbox independently on the same candidate, before their offline tests, and remain on the promotion critical path.

## non-goals

- Using caches as release evidence, changing tests or package publishers, storing release credentials, using fallback cache keys, or increasing cache retention per language.

## slices

- global_gate: none

### S1 — Share one exact toolbox cache writer and bounded certification readers
- **Status**: review
- **Files**: `new:.github/actions/build-toolbox/action.yml`, `.github/actions/build-docs/action.yml`, `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/toolbox/toolbox-build.spec.ts`
- **Gate**: type
- **Decisions**: Preserve the exact existing input digest and UTC-week key. One trusted canonical default-branch Docs writer saves only after verified success. Preview and bindings use exact read-only restoration, inspect local builder and disk capacity, build the known candidate toolbox with the existing named engine, and cold-build on mismatch or failure. Keep the existing size bound and avoid enabling the cache in registry or privileged publisher jobs.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` and `bun test tools/scripts/toolbox/toolbox-build.spec.ts` for ownership, weekly input identity, platform support, and safe cold fallback."
  - "Run `bun run validate` and `bun run typecheck`. Compare exact hosted cold and warm toolbox restore plus build timings for both selected CI jobs."
- shipped-in: `dc9f8b744560`
- ledger: {"activeMs":237173,"agent":"gpt-6.2-sol","at":"2026-12-29T01:23:23.173Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-ad0fa6cd-S1/reuse-pinned-toolbox-layers-across-local-github","wallMs":237173}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/toolbox/toolbox-build.spec.ts @d2ae49a

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` and `bun test tools/scripts/toolbox/toolbox-build.spec.ts` for ownership, weekly input identity, platform support, and safe cold fallback.
- Run `bun run validate` and `bun run typecheck`. Compare exact hosted cold and warm toolbox restore plus build timings for both selected CI jobs.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T00:46:04.483Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-ad0fa6cd-all-G18/share-certification-toolbox-cache"}
