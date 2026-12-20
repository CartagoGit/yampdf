---
id: x-adec97a6
title: "Add an explicit runner-only CI certification scenario"
kind: fix
status: review
type: proposal
track: ci
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T07:50:40.246Z
---

# x-adec97a6 — Add an explicit runner-only CI certification scenario

## goal

Prove that a runner-only workflow scenario selects bindings-tier1 and executes the current local runner contract after the existing core/engine provisioning.

## why

Current CI has bindings-tier1 and runs `bun test apps/runner/tests/ --timeout 60000`, but tools/scripts/ci/workflows.script.ts has no runner-only scenario. The archived acceptance names obsolete apps/yampdf/tests, so the follow-up must target the current apps/runner/tests path without adding a second provisioning job. Historical review and source provenance: {"proposalId": "x-09cc19bc", "historicalProposalBlob": "1e9303f2e91a1d3bcd59c59801fb1e84c332f124", "observedCurrentCommit": "82e5732f1"}. Retain archived evidence until resolved: refs/retired/fix/gpt-6.2-sol/x-b9199d6f-all/scope-local-runner-binding-certification.

## non-goals

- Do not duplicate bindings-tier1, alter certification semantics, or provision a second toolbox/engine.

## slices

- global_gate: none

### S1 — Model and assert runner-only bindings certification
- **Status**: review
- **Files**: `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Add a deterministic runner-only scenario to the existing workflow audit, assert it selects bindings-tier1 and the job runs apps/runner/tests after current core/engine setup, and keep the existing aggregate/cancellation scenarios unchanged. Keep workflow and certification adapter unchanged if existing routing matches the scenario; assert the actual workflow commands and their order from parsed YAML.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts runner-only` and verify the scenario selects bindings-tier1 and checks `bun test apps/runner/tests/ --timeout 60000` after core/engine provisioning."
  - "Run `bun tools/scripts/ci/workflows.script.ts` and verify all existing certification scenarios remain green."
  - "Run `bun run typecheck` and `bun run validate`."
- ledger: {"activeMs":35940,"agent":"gpt-6.2-sol","at":"2026-12-20T08:06:33.940Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-adec97a6-S1/add-an-explicit-runner-only-ci-certification","wallMs":788940}
- shipped-in: `d7645d88b6e7`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts runner-only` and verify the scenario selects bindings-tier1 and checks `bun test apps/runner/tests/ --timeout 60000` after core/engine provisioning.
- Run `bun tools/scripts/ci/workflows.script.ts` and verify all existing certification scenarios remain green.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T07:50:47.210Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-adec97a6-all/work"}
