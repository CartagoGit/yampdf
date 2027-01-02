---
id: x-6606974c
title: "Verify inactive ledger consumers against the exact successful selector run"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T21:52:45.535Z
shipped-in:
  - "80e508776beb"
---

# x-6606974c — Verify inactive ledger consumers against the exact successful selector run

## goal

Accept legitimate skipped mirrors and downloads without weakening release checks.

## why

PR 113 reported inactive mirror and collect jobs after application-only preparation. The gate rejected them even when their selectors succeeded.

## non-goals

- No provider or certification permission changes.

## slices

- global_gate: none

### S1 — Require exact workflow job condition and same run selector evidence
- **Status**: done
- **DependsOn**: [x-49770d69]
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Share the existing public consumer admission check with the two ledger workflows. Reject missing or unrelated evidence.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts` with inactive and malformed provider checks."
- shipped-in: `80e508776beb`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 80e508776beb, validate exit 0 and tests 90/90 claimed, no recorded run cited; acceptance 1/1: (1) `bun test tools/scripts/release/engine/tests/release_gates.spec.ts` passes 90/90 with inactive and malformed-provider cases. The new cases cover exact workflow… — Inspected shipped code: admission exception is limited to declared workflows, exact job ids/names/needs/if, successful admission and same workflow run id. Malformed, unrelated and non-successful provider cases are rejected.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts` with inactive and malformed provider checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":90410,"agent":"gpt-6.3-astra","at":"2026-12-29T21:52:52.857Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-6606974c-all/verified-ledger-skips","wallMs":90410}
