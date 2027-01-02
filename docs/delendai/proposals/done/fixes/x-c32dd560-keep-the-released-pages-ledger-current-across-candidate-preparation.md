---
id: x-c32dd560
title: "Keep the released Pages ledger current across candidate preparation"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T05:00:51.469Z
shipped-in:
  - "ab7d229b887c52da845256fac2500bc9a57b5768"
---

# x-c32dd560 — Keep the released Pages ledger current across candidate preparation

## goal

Allow pending version preparation to coexist with a running Docs build while rejecting any stale public receipt or release identity.

## why

Run 52682328899 dropped the verified v0.63.3 receipt refresh when preparation advanced only the candidate versions map.

## non-goals

- No publication from a candidate tree, ignoring receipt changes or bypassing ancestry checks.

## slices

- global_gate: none

### S1 — Resolve the current released ledger consistently at dispatch and deployment
- **Status**: done
- **DependsOn**: [c-1386593b, c-15855464]
- **Files**: `.github/workflows/pages-release.yml`, `.github/workflows/pages.yml`, `tools/scripts/ci/pages-release.script.ts`, `tools/scripts/ci/pages-release.spec.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Select the nearest actual released ledger with identical content outside the pending versions map. Fail closed on any other drift.
- acceptance:
  - "Run `bun test tools/scripts/ci/pages-release.spec.ts` with actual preparation drift, stale release, and receipt replacement fixtures."
- shipped-in: `2db82de2309c`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ab7d229b887c, validate exit 0 and tests 244/244 claimed, no recorded run cited; acceptance 1/1: (1) af8c36f90 retained Pages receipt fixtures pass 244 tests, including preparation drift, stale release, receipt replacement, and shared ledger snapshot checks. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer05-tests.log Pages receipt fixtures

## acceptance

- Run `bun test tools/scripts/ci/pages-release.spec.ts` with actual preparation drift, stale release, and receipt replacement fixtures.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":685181,"agent":"gpt-6.3-astra","at":"2026-12-30T05:00:58.258Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-c32dd560-all-G2/keep-released-pages-current","wallMs":685181}
