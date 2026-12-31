---
id: x-6193847d
title: "Explain missing retained certification coverage without disclosing credentials"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T00:43:11.886Z
shipped-in:
  - "ab9b93e08328"
---

# x-6193847d — Explain missing retained certification coverage without disclosing credentials

## goal

Identify the failed stage when CI repeats a suite instead of reusing verified retained evidence.

## why

PR 115 reran six suites on an unchanged tree. A later replay selected none. Silent failures prevent separating missing artifacts, job checks, downloads and mismatched records.

## non-goals

- No relaxed evidence validation or changes to workflow permissions.

## slices

- global_gate: none

### S1 — Record bounded stage-specific certification diagnostics
- **Status**: done
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: Use fixed stage identifiers and numeric run IDs only. Never log exception strings or response bodies. Keep the existing conservative fallback.
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts` covering redaction, success and failures."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `ab9b93e08328`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at ab9b93e08328, validate exit 0 and tests 122/122 claimed, no recorded run cited; acceptance 2/2: (1) certification.spec.ts passed 122/122 with redaction, success and failure coverage (2) typecheck and validate both passed — Independent targeted evidence complete.

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts` covering redaction, success and failures.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":670095,"agent":"gpt-6.3-astra","at":"2026-12-30T00:43:18.174Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-6193847d-all/certification-reuse-diagnostics","wallMs":670095}
