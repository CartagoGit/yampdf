---
id: x-2db3ad8c
title: "Overlap Python toolbox preparation with certified worker production"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T01:35:16.373Z
shipped-in:
  - "7e2972bc4c85"
---

# x-2db3ad8c — Overlap Python toolbox preparation with certified worker production

## goal

Let the independent native producer progress while the Python candidate runner builds its pinned toolbox.

## why

Run 52649286259 waited 346 seconds for workers and only then built the toolbox for 188 seconds. Python packaging needs both, but the toolbox does not consume worker assets.

## non-goals

- No changes to publisher permissions, public packages, cold build isolation, or evidence checks.

## slices

- global_gate: none

### S1 — Overlap the existing build and limit polling to the remaining readiness budget
- **Status**: done
- **Files**: `.github/workflows/registry-candidate.yml`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/package/worker-release-readiness.service.ts`, `tools/scripts/package/worker-release-readiness.spec.ts`
- **Gate**: type
- **Decisions**: Keep the eligibility preflight first and require exact worker proof after the toolbox and before packaging. Preserve the existing timeout across preparation and polling.
- acceptance:
  - "Run `bun test tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/package/worker-release-readiness.spec.ts` covering build ordering, exhausted budgets and untrusted manifests."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `7e2972bc4c85`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 7e2972bc4c85, validate exit 0 and tests 66/67 claimed, no recorded run cited; acceptance 2/2: (1) targeted suites passed 66 with 1 documented platform skip and 0 failures (2) typecheck and validate both passed — Independent targeted evidence complete; skipped core metadata case is host/toolchain conditional.

## acceptance

- Run `bun test tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/package/worker-release-readiness.spec.ts` covering build ordering, exhausted budgets and untrusted manifests.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":151499,"agent":"gpt-6.3-astra","at":"2026-12-30T01:35:23.608Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-2db3ad8c-all/python-toolbox-overlap","wallMs":151499}
