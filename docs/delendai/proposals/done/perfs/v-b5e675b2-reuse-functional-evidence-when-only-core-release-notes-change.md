---
id: v-b5e675b2
title: "Reuse functional evidence when only core release notes change"
kind: perf
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T07:22:45.514Z
shipped-in:
  - "8f5a2cfacccc25e778c1d9653227b062c9292385"
---

# v-b5e675b2 — Reuse functional evidence when only core release notes change

## goal

Avoid duplicate functional suites on generated Rust changelog updates while retaining Docs validation and certification for all code changes.

## why

Run 52700834441 selected five suites after 52700381781 certified identical production code. Only release notes and proposal metadata changed.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Separate the core changelog from runtime inputs
- **Status**: done
- **DependsOn**: [x-6193847d]
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: Exclude only the exact registry-derived core changelog from functional consumers. Keep the docs suite and always-on gates. Require a verified ancestor and preserve cumulative source coverage.
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts` with notes-only, changed code, and missing evidence cases."
- shipped-in: `d3d953f3b44f`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 8f5a2cfacccc, validate exit 0 and tests 244/244 claimed, no recorded run cited; acceptance 1/1: (1) af8c36f90: 244 tests passed, including notes-only reuse, changed-core invalidation, and missing-evidence rejection. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer05-tests.log core notes-only reuse and strict invalidation

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts` with notes-only, changed code, and missing evidence cases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":618000,"agent":"gpt-6.3-astra","at":"2026-12-30T07:22:51.552Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/v-b5e675b2-all/scope-core-notes","wallMs":618000}
