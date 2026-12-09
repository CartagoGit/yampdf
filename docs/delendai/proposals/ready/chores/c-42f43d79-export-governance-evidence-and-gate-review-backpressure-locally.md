---
id: c-42f43d79
title: "Export governance evidence and gate review backpressure locally"
kind: chore
status: ready
type: proposal
track: governance
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T21:18:34.120Z
---

# c-42f43d79 — Export governance evidence and gate review backpressure locally

## goal

Add repository-visible, machine-readable governance scripts that report active implement/review units, per-surface certified SHA, and proposal status drift against Git merge evidence; automatically produce evidence-based reconciliation reports; and make the documented local work-entry wrapper refuse new claims when configured review debt exceeds its limit.

## why

DelendAI coordinates proposal units and reviews outside this repository's source tree, while this audit asks the project to expose useful backpressure facts locally. Today the repository has WIP refs, proposal folders and CI history but no one command that correlates active units, certified SHA and shipped merge evidence, and no repository-owned claim gate. A policy-only statement would be vague and a server-internal patch would exceed this repository's authority.

## non-goals

- Do not patch, publish or depend on private DelendAI server internals; consume only documented CLI/JSON outputs, Git evidence and proposal Markdown in this repository.
- Do not automatically transition, review or close proposals. Evidence-based reconciliation reports only; lifecycle changes still use DelendAI review/transition tools.
- Do not claim the wrapper blocks a caller who intentionally invokes delendai work enter directly; document and test the repository-local workflow it owns.
- Do not duplicate x-b9199d6f CI certification logic or create a second certification ledger.
- Do not store secrets, usernames, environment snapshots or `.cache` runtime state in committed evidence.

## slices

- global_gate: e2e

### S1 — Export active units and certified surface evidence as stable JSON
- **Status**: pending
- **Files**: `new:tools/scripts/governance/evidence.model.ts`, `new:tools/scripts/governance/evidence-export.script.ts`, `new:tools/scripts/governance/governance.spec.ts`
- **Gate**: e2e
- **Decisions**: The exporter consumes only documented DelendAI work/proposal CLI JSON, current Git WIP refs and the machine-readable certification record owned by x-b9199d6f. It emits a versioned repository-visible schema containing active implement/review units, each proposal/slice/ref/topic, per-surface certified SHA, candidate origin/develop, evidence age and redacted absence/unavailable states. Missing external data is represented explicitly and yields a named exit code; it never invents counts by scraping prose or reading private server state. Committed examples contain only synthetic data; real runtime export is directed to ignored CI/cache artifacts.
- acceptance:
  - "`bun test tools/scripts/governance/governance.spec.ts --bail` exits 0 and synthetic implement/review/lock/CI fixtures produce stable versioned JSON with exact proposal, slice, ref, unit kind and certified-SHA fields."
  - "`bun test tools/scripts/governance/governance.spec.ts --bail` exits 0 and missing, malformed or stale DelendAI/CI inputs are named in machine-readable errors instead of becoming zero debt or a fabricated SHA."
  - "`bun tools/scripts/governance/evidence-export.script.ts --fixture` exits 0 and emits only synthetic non-secret fields while documenting the real export path as ignored/runtime evidence."
  - "`bunx tsc --noEmit` exits 0."

### S2 — Detect proposal status drift from merge and shipped evidence
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `new:tools/scripts/governance/proposal-reconcile.script.ts`, `new:tools/scripts/governance/proposal-reconcile.spec.ts`
- **Gate**: e2e
- **Decisions**: The reconciliation script reads canonical proposal folders, slices, statuses, shipped-in/ledger lines and Git merge ancestry on origin/develop and owned WIP refs. It emits stale candidates only when merge evidence is exact: proposal/slice file change present in a descendant merge, or a declared shipped SHA has landed, while the on-disk status remains inconsistent. It never infers a lifecycle transition from commit-message text alone. The output is a stable plan with proposalId, sliceId, current status, evidence SHA, confidence and required transition tool call; automatic reconciliation means the comparison/export runs mechanically, not that the script calls review/transition tools.
- acceptance:
  - "`bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` exits 0 and a synthetic delivered merge with a stale pending slice produces one exact reconciliation item citing the landed SHA and expected pending evidence."
  - "`bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` exits 0 and unrelated commits, message-only claims, unlanded WIP refs and ambiguous shared-file changes produce no transition recommendation."
  - "`bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` exits 0 and a stale in-review/done/ready mismatch is exported as a machine-readable advisory without mutating or transitioning the proposal."
  - "`bun tools/scripts/governance/proposal-reconcile.script.ts --fixture` exits 0."

### S3 — Block local work claims when configured review debt is over limit
- **Status**: pending
- **DependsOn**: [S1, S2]
- **Files**: `new:tools/scripts/governance/backpressure.policy.json`, `new:tools/scripts/governance/claim-gate.script.ts`, `new:tools/scripts/governance/work-enter.script.ts`, `new:tools/scripts/governance/claim-gate.spec.ts`, `package.json`
- **Gate**: e2e
- **Decisions**: A checked-in policy defines finite limits for active implement units, unclaimed review slices, review rounds per slice and evidence staleness. `bun run work:enter -- ...` executes claim-gate first and forwards identical arguments to delendai work enter only on pass. The gate counts implement/review units from the exported schema and refuses with the offending debt count, configured limit, oldest proposal/slice and the required local review action. Direct DelendAI invocation remains outside the repository wrapper's authority and is documented as a bypass, not falsely described as blocked. Emergency override is explicit, named in output and time-scoped in the evidence export rather than a hidden always-on flag.
- acceptance:
  - "`bun test tools/scripts/governance/claim-gate.spec.ts --bail` exits 0 and synthetic debt at or below every configured limit forwards the exact work-enter arguments once."
  - "`bun test tools/scripts/governance/claim-gate.spec.ts --bail` exits 0 and debt one unit above the review limit exits non-zero without invoking work enter and names the oldest blocking proposal/slice."
  - "`bun test tools/scripts/governance/claim-gate.spec.ts --bail` exits 0 and malformed policy, unavailable evidence and stale certified SHA fail closed with stable machine-readable diagnostics."
  - "`bun run work:enter -- --help` exits 0 and exposes the wrapper without starting a unit or mutating refs."

### S4 — Integrate governance reporting into validation and repository policy
- **Status**: pending
- **DependsOn**: [S3]
- **Files**: `tools/scripts/validate/validate.script.ts`, `docs/delendai/AGENT-BOOTSTRAP.md`, `docs/delendai/PROJECT-POLICY.md`, `docs/quality.md`, `docs/delendai/host-hints/agent-instructions.generated.md`
- **Gate**: e2e
- **Decisions**: Validation runs the governance scripts against synthetic fixtures, verifies policy/schema/script wiring and ensures real-export paths remain ignored. The bootstrap/policy names the repository wrapper as the local work-entry path, records that server internals are external, and defines the machine-readable evidence/reconciliation export as the supported boundary. Quality documentation distinguishes CI certification SHA, active-unit evidence and proposal merge drift. Generated host hints are updated only by the canonical generator; no unrelated instruction copy is edited.
- acceptance:
  - "`bun run validate` exits 0 and proves the policy limits, evidence schema, reconciliation fixtures and work-entry wrapper are executable and internally consistent."
  - "`bun tools/scripts/governance/evidence-export.script.ts --fixture` and `bun tools/scripts/governance/proposal-reconcile.script.ts --fixture` both exit 0 through the paths documented in the bootstrap."
  - "`bun run validate` exits 1 after a negative mutation that raises active review debt past the configured limit and names the blocking proposal/slice."
  - "`bunx tsc --noEmit` exits 0."

## acceptance

- `bun test tools/scripts/governance/governance.spec.ts --bail` exits 0 and synthetic implement/review/lock/CI fixtures produce stable versioned JSON with exact proposal, slice, ref, unit kind and certified-SHA fields.
- `bun test tools/scripts/governance/governance.spec.ts --bail` exits 0 and missing, malformed or stale DelendAI/CI inputs are named in machine-readable errors instead of becoming zero debt or a fabricated SHA.
- `bun tools/scripts/governance/evidence-export.script.ts --fixture` exits 0 and emits only synthetic non-secret fields while documenting the real export path as ignored/runtime evidence.
- `bunx tsc --noEmit` exits 0.
- `bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` exits 0 and a synthetic delivered merge with a stale pending slice produces one exact reconciliation item citing the landed SHA and expected pending evidence.
- `bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` exits 0 and unrelated commits, message-only claims, unlanded WIP refs and ambiguous shared-file changes produce no transition recommendation.
- `bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` exits 0 and a stale in-review/done/ready mismatch is exported as a machine-readable advisory without mutating or transitioning the proposal.
- `bun tools/scripts/governance/proposal-reconcile.script.ts --fixture` exits 0.
- `bun test tools/scripts/governance/claim-gate.spec.ts --bail` exits 0 and synthetic debt at or below every configured limit forwards the exact work-enter arguments once.
- `bun test tools/scripts/governance/claim-gate.spec.ts --bail` exits 0 and debt one unit above the review limit exits non-zero without invoking work enter and names the oldest blocking proposal/slice.
- `bun test tools/scripts/governance/claim-gate.spec.ts --bail` exits 0 and malformed policy, unavailable evidence and stale certified SHA fail closed with stable machine-readable diagnostics.
- `bun run work:enter -- --help` exits 0 and exposes the wrapper without starting a unit or mutating refs.
- `bun run validate` exits 0 and proves the policy limits, evidence schema, reconciliation fixtures and work-entry wrapper are executable and internally consistent.
- `bun tools/scripts/governance/evidence-export.script.ts --fixture` and `bun tools/scripts/governance/proposal-reconcile.script.ts --fixture` both exit 0 through the paths documented in the bootstrap.
- `bun run validate` exits 1 after a negative mutation that raises active review debt past the configured limit and names the blocking proposal/slice.
- `bunx tsc --noEmit` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T21:18:38.127Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/c-42f43d79-all/review-backpressure-reconcile"}
