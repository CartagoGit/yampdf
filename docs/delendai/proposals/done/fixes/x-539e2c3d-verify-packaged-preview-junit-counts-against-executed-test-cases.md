---
id: x-539e2c3d
title: "Verify packaged Preview JUnit counts against executed test cases"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T01:12:57.579Z
shipped-in:
  - "a64fdcf98258"
---

# x-539e2c3d — Verify packaged Preview JUnit counts against executed test cases

## goal

Accept hosted and local packaged Preview evidence only when the bounded Bun JUnit document proves the successful test and .NET outcomes recorded under the existing receipt contract.

## why

Release audit P2-11 confirmed that the recorder subtracts aggregate failures and skips but ignores errors and never reconciles testcase evidence. Existing positive fixtures accept 75 declared tests with zero or two cases. The separate .NET regex can accept both named outcomes even when an unrelated testcase has an error. Real Bun JUnit omits errors when zero, and actual packaged .NET evidence nests 36 of its 87 testcases under a describe suite.

## non-goals

- Change the receipt schema, existing zero-skips policy, certified worker or archive identity checks, hosted run identity checks, or local versus hosted evidence boundaries.
- Change package publishing, dispatch a workflow, rewrite historical receipts, or add a runtime dependency to any product or SDK.

## slices

- global_gate: none

### S1 — Parse and reconcile the bounded Bun JUnit once before recording evidence
- **Status**: done
- **Files**: `tools/scripts/package/preview-sdk-proof.script.ts`, `tools/scripts/package/preview-sdk-proof-gate.service.ts`, `new:tools/scripts/package/preview_junit_helper.py`, `tools/scripts/package/preview-sdk-proof-gate.spec.ts`, `tools/scripts/package/preview-sdk-proof-receipt.spec.ts`, `tools/scripts/ci/preview-sdk-workflow.spec.ts`
- **Gate**: type
- **Decisions**: Keep the owner-facing Bun and TypeScript recorder and invoke the existing host/toolbox Python 3 standard library only for recording, via a fixed-argument child process with bounded XML stdin, time and result output. Document the PROJECT-POLICY §3.1 necessity in the Python header: ElementTree provides XML well-formedness, duplicate-attribute rejection and a parser-level DTD guard without adding a package or maintaining an XML parser; Bun has no suitable built-in, and locked transitive SAX strict mode still needs defensive root and duplicate-attribute handling. Use one parse for summary and .NET cases. Require one unnamespaced testsuites document with valid suite/case edges, recursively verify each suite and aggregate counter against actual outcomes, count each testcase once, and treat omitted errors as zero only when no errors are observed. Reject malformed, conflicting or missing required counters and all failures or errors before writing a receipt in local and hosted modes. Preserve the existing separate skipped count and refusal to record a skipped run. Check each required named .NET testcase exactly once and passed from that same parse, only when .NET is part of the proof. Keep hosted Ubuntu workflow production unchanged and extend its existing shell-step test without dispatching.
- acceptance:
  - "Run `bun test tools/scripts/package/preview-sdk-proof-gate.spec.ts --bail` for faithful Bun reports containing nested suites, escaped names, ordinary duplicate parametrized names and omitted errors. Verify per-suite and aggregate accounting, separate skipped cases, and refusal of unrelated testcase errors hidden by clean counters, declared errors, mismatched nested or aggregate counts, nonpositive evidence, invalid or unsafe counts, malformed XML, duplicate attributes, extra roots and DTD declarations. Diagnostic XML-like text must not count as an outcome."
  - "Run `bun test tools/scripts/package/preview-sdk-proof-receipt.spec.ts --bail` using real testcase elements for every positive fixture. Verify both recorder modes produce no output on invalid JUnit; enforce missing, duplicate, skipped or failed required .NET cases and exact existing .NET execution provenance. Verify valid local and hosted evidence retain their current identities, archive and worker checks, and existing separation."
  - "Run `bun test tools/scripts/ci/preview-sdk-workflow.spec.ts --bail` to exercise the actual existing test and record step with isolated stubs: a failing Bun test piped through tee must stop before recording, and a passing run must forward the exact reporter XML path. Keep the existing workflow syntax and offline worker mount tests green. Run `bun run typecheck` and `bun run validate`."
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof-gate.spec.ts @e002b23
- criterion-evidence: 2 pass tools/scripts/package/preview-sdk-proof-receipt.spec.ts @e002b23
- criterion-evidence: 3 pass tools/scripts/ci/preview-sdk-workflow.spec.ts @e002b23
- ledger: {"activeMs":318010,"agent":"gpt-6-luna","at":"2026-12-16T01:22:57.010Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-539e2c3d-S1/verify-packaged-preview-junit-counts-against","wallMs":318010}
- shipped-in: `a64fdcf98258`
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof-gate.spec.ts @e002b23
- criterion-evidence: 2 pass tools/scripts/package/preview-sdk-proof-receipt.spec.ts @e002b23
- criterion-evidence: 3 pass tools/scripts/ci/preview-sdk-workflow.spec.ts @e002b23
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof-gate.spec.ts @e002b23
- criterion-evidence: 2 pass tools/scripts/package/preview-sdk-proof-receipt.spec.ts @e002b23
- criterion-evidence: 3 pass tools/scripts/ci/preview-sdk-workflow.spec.ts @e002b23
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof-gate.spec.ts @e002b23
- criterion-evidence: 2 pass tools/scripts/package/preview-sdk-proof-receipt.spec.ts @e002b23
- criterion-evidence: 3 pass tools/scripts/ci/preview-sdk-workflow.spec.ts @e002b23
- review-log: approved by gpt-5.6-luna — verified at a64fdcf98258, validate exit 0 and tests 39/39 claimed, no recorded run cited; acceptance 3/3: (1) preview-sdk-proof-gate.spec passed 20/20 with 47 expectations, covering nested accounting, hidden errors, malformed XML, duplicate attributes, DTD, unsafe coun… (2) preview-sdk-proof-receipt.spec passed 14/14 with 58 expectations, covering invalid refusal, local/hosted separation, provenance, archive/worker checks, and req… (3) preview-sdk-workflow.spec passed 5/5 with 18 expectations; typecheck and bun run validate passed — Genuine Luna review on canonical delivery d5019e71d03fea178dc35dbd7e59590802cee532; clean owned worktree and exact implementation a64fdcf98258.

## acceptance

- Run `bun test tools/scripts/package/preview-sdk-proof-gate.spec.ts --bail` for faithful Bun reports containing nested suites, escaped names, ordinary duplicate parametrized names and omitted errors. Verify per-suite and aggregate accounting, separate skipped cases, and refusal of unrelated testcase errors hidden by clean counters, declared errors, mismatched nested or aggregate counts, nonpositive evidence, invalid or unsafe counts, malformed XML, duplicate attributes, extra roots and DTD declarations. Diagnostic XML-like text must not count as an outcome.
- Run `bun test tools/scripts/package/preview-sdk-proof-receipt.spec.ts --bail` using real testcase elements for every positive fixture. Verify both recorder modes produce no output on invalid JUnit; enforce missing, duplicate, skipped or failed required .NET cases and exact existing .NET execution provenance. Verify valid local and hosted evidence retain their current identities, archive and worker checks, and existing separation.
- Run `bun test tools/scripts/ci/preview-sdk-workflow.spec.ts --bail` to exercise the actual existing test and record step with isolated stubs: a failing Bun test piped through tee must stop before recording, and a passing run must forward the exact reporter XML path. Keep the existing workflow syntax and offline worker mount tests green. Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T01:13:06.909Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-539e2c3d-all/work"}
