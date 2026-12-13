---
id: c-42f43d79
title: "Export governance evidence and reconcile landed proposal status"
kind: chore
status: done
type: proposal
track: governance
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T21:18:34.120Z
shipped-in:
  - "4956bec5dab3"
  - "fffe71326883"
  - "c8d5ff5aaf68"
---

# c-42f43d79 — Export governance evidence and reconcile landed proposal status

## goal

Add read-only machine-readable reports for active implement and review units, per-surface certified SHAs, and proposal status drift against exact Git merge evidence.

## why

The repository has separate WIP refs, proposal lifecycle evidence and CI certification records. An exact cross-check helps maintainers distinguish delivered work with stale metadata from genuinely pending implementation. Documented DelendAI tools still govern proposal lifecycle and work entry.

## why this design

- The repository owns what it can prove: documented CLI JSON, Git refs/ancestry, proposal Markdown and CI certification records. Private server state is deliberately outside the contract.
- Reconciliation is evidence generation plus a next tool call, not an invisible lifecycle side effect. Review, transition and close remain separate accountable operations.

## architecture

| Layer | Contract |
|---|---|
| Evidence model | Versioned redacted schema for active implement/review units, WIP refs, certified surface SHA, origin/develop and staleness. |
| Reconciliation engine | Compares proposal status/ledger/shipped evidence to exact Git merge ancestry and emits an advisory transition plan only. |
| Validation/docs | Synthetic fixtures prove evidence and error handling; real runtime exports remain ignored and secret-free. |

## non-goals

- Do not patch, publish or depend on private DelendAI server internals; consume only documented CLI/JSON outputs, Git evidence and proposal Markdown in this repository.
- Do not automatically transition, review or close proposals. Evidence-based reconciliation reports only; lifecycle changes still use DelendAI review/transition tools.
- Do not duplicate x-b9199d6f CI certification logic or create a second certification ledger.
- Do not store secrets, usernames, environment snapshots or `.cache` runtime state in committed evidence.

## slices

- global_gate: e2e

### S1 — Export verified work totals and per-surface certification evidence
- **Status**: done
- **Files**: `new:tools/scripts/governance/evidence.model.ts`, `new:tools/scripts/governance/evidence-export.script.ts`, `new:tools/scripts/governance/governance.spec.ts`
- **Gate**: e2e
- **Decisions**: Read stable aggregate unit counts from documented work status JSON and exact local/remote-tracking work refs from Git. Report those as separate kinds of evidence. Read an optional explicit CI receipt and preserve verified per-surface SHA, the candidate SHA and overall covered status without a duplicate certification engine. The installed work progress command is reported separately in Delendai x-cb8ac47b; unavailable detailed live rows do not prevent an advisory export.
- acceptance:
  - "`bun test tools/scripts/governance/governance.spec.ts --bail` verifies stable unit totals, exact Git work-ref inventory and per-surface certified SHA without labeling individual refs as live ownership."
  - "`bun tools/scripts/governance/evidence-export.script.ts --fixture` emits deterministic synthetic evidence. Live mode reports missing, malformed and stale sources explicitly, with an optional existing CI receipt."
  - "`bun run typecheck` and `bun run validate` exit zero."
- criterion-evidence: 1 fail tools/scripts/governance/governance.spec.ts @3743344
- ledger: {"activeMs":307187,"agent":"gpt-6.2-sol","at":"2026-12-12T10:29:54.187Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-42f43d79-S1/export-governance-evidence-and-reconcile-landed","wallMs":307187}
- shipped-in: `4956bec5dab3`
- criterion-evidence: 1 fail tools/scripts/governance/governance.spec.ts @3743344
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail tools/scripts/governance/governance.spec.ts @3743344
- criterion-evidence: 1 fail tools/scripts/governance/governance.spec.ts @3743344
- review-log: approved by mai-code-2-flash — verified at 4956bec5dab3, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g13): 3 pass, 0 fail, 17 expect() calls, exit 0 (17ms) — the rows "export separates … (2) Ran --fixture: exit 0 emitting the deterministic synthetic record (schemaVersion 1, observedAt 2026-01-01T00:00:00.000Z, synthetic aaaa... integrationSha, unit… (3) bun run typecheck exit 0; bun run validate PASS exit 0 in the review worktree. — All three S1 gates executed once each in the review worktree. The implementation-time criterion-evidence fail line @3743344 was a WIP record at an intermediate commit. Non-goals hold: only the three new tools/scripts/governance files, no lifecycle side effects, no duplicate certification engine, no secrets in evidence.

### S2 — Detect proposal status drift from merge and shipped evidence
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `new:tools/scripts/governance/proposal-reconcile.script.ts`, `new:tools/scripts/governance/proposal-reconcile.spec.ts`
- **Gate**: e2e
- **Decisions**: The reconciliation script reads canonical proposal folders, slices, statuses, shipped-in/ledger lines and Git merge ancestry on origin/develop and owned WIP refs. It emits stale candidates only when merge evidence is exact: proposal/slice file change present in a descendant merge, or a declared shipped SHA has landed, while the on-disk status remains inconsistent. It never infers a lifecycle transition from commit-message text alone. The output is a stable plan with proposalId, sliceId, current status, evidence SHA, confidence and required transition tool call; automatic reconciliation means the comparison/export runs mechanically, not that the script calls review/transition tools.
- acceptance:
  - "`bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` exits 0 and a synthetic delivered merge with a stale pending slice produces one exact reconciliation item citing the landed SHA and expected pending evidence."
  - "`bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` exits 0 and unrelated commits, message-only claims, unlanded WIP refs and ambiguous shared-file changes produce no transition recommendation."
  - "`bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` exits 0 and a stale in-review/done/ready mismatch is exported as a machine-readable advisory without mutating or transitioning the proposal."
  - "`bun tools/scripts/governance/proposal-reconcile.script.ts --fixture` exits 0."
- criterion-evidence: 1 fail tools/scripts/governance/proposal-reconcile.spec.ts @3f14b03
- criterion-evidence: 2 fail tools/scripts/governance/proposal-reconcile.spec.ts @3f14b03
- criterion-evidence: 3 fail tools/scripts/governance/proposal-reconcile.spec.ts @3f14b03
- ledger: {"activeMs":361160,"agent":"gpt-6.2-sol","at":"2026-12-13T11:20:07.160Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-42f43d79-S2/export-governance-evidence-and-reconcile-landed","wallMs":361160}
- shipped-in: `fffe71326883`
- criterion-evidence: 1 fail tools/scripts/governance/proposal-reconcile.spec.ts @3f14b03
- criterion-evidence: 2 fail tools/scripts/governance/proposal-reconcile.spec.ts @3f14b03
- criterion-evidence: 3 fail tools/scripts/governance/proposal-reconcile.spec.ts @3f14b03
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail tools/scripts/governance/proposal-reconcile.spec.ts @3f14b03
- criterion-evidence: 2 fail tools/scripts/governance/proposal-reconcile.spec.ts @3f14b03
- criterion-evidence: 3 fail tools/scripts/governance/proposal-reconcile.spec.ts @3f14b03
- criterion-evidence: 1 fail tools/scripts/governance/proposal-reconcile.spec.ts @3f14b03
- criterion-evidence: 2 fail tools/scripts/governance/proposal-reconcile.spec.ts @3f14b03
- criterion-evidence: 3 fail tools/scripts/governance/proposal-reconcile.spec.ts @3f14b03
- review-log: approved by mai-code-2-flash — verified at fffe71326883, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 4/4: (1) Ran exactly as declared: 7 pass, 0 fail, 18 expect() calls, exit 0 (1.4s) — the row "reports exactly the merged pending slice and leaves the repository untouch… (2) Green in the same declared run: rows "ignores a message-only claim, an unrelated stamp, and an unlanded work ref" and "ignores a shared path that cannot be att… (3) Green in the same declared run; the "leaves the repository untouched" assertion verifies no mutation, and the fixture export (criterion 4) emits the machine-re… (4) Ran it: exit 0, emitting the deterministic advisory JSON (schemaVersion 1, synthetic c-01234567 S1 advisory with currentStatus proposal/folder fields). — All four S2 gates executed once each in the review worktree. The three implementation-time criterion-evidence fail lines @3f14b03 were WIP records at an intermediate commit. The comparison runs mechanically; no review/transition tool is ever called by the script (non-goal held).

### S3 — Block local work claims when configured review debt is over limit
- **Status**: retired
- **Retired**: This audit suggestion would block unrelated implementation when review evidence or its identity bridge is unavailable. Exact advisory reporting addresses the verified reconciliation gap while the established repo gates govern changes.
- **DependsOn**: [S1, S2]
- **Files**: `new:tools/scripts/governance/backpressure.policy.json`, `new:tools/scripts/governance/claim-gate.script.ts`, `new:tools/scripts/governance/work-enter.script.ts`, `new:tools/scripts/governance/claim-gate.spec.ts`, `package.json`
- **Gate**: e2e
- **Decisions**: A checked-in policy defines finite limits for active implement units, unclaimed review slices, review rounds per slice and evidence staleness. `bun run work:enter -- ...` executes claim-gate first and forwards identical arguments to delendai work enter only on pass. The gate counts implement/review units from the exported schema and refuses with the offending debt count, configured limit, oldest proposal/slice and the required local review action. Direct DelendAI invocation remains outside the repository wrapper's authority and is documented as a bypass, not falsely described as blocked. Emergency override is explicit, named in output and time-scoped in the evidence export rather than a hidden always-on flag.
- acceptance:
  - "`bun test tools/scripts/governance/claim-gate.spec.ts --bail` exits 0 and synthetic debt at or below every configured limit forwards the exact work-enter arguments once."
  - "`bun test tools/scripts/governance/claim-gate.spec.ts --bail` exits 0 and debt one unit above the review limit exits non-zero without invoking work enter and names the oldest blocking proposal/slice."
  - "`bun test tools/scripts/governance/claim-gate.spec.ts --bail` exits 0 and malformed policy, unavailable evidence and stale certified SHA fail closed with stable machine-readable diagnostics."
  - "`bun run work:enter -- --help` exits 0 and exposes the wrapper without starting a unit or mutating refs."
- review-state: in_review
- review-implementer: gpt-6.2-sol

### S4 — Document the read-only governance reports
- **Status**: done
- **DependsOn**: [S1, S2]
- **Files**: `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Document both existing proposal evidence commands in the quality guide. Explain unavailable data, exact certification SHA and merge ancestry, review priority and actionable manual lifecycle commands without introducing a second workflow or mandatory claim gate.
- acceptance:
  - "`bun tools/scripts/governance/evidence-export.script.ts --fixture` and `bun tools/scripts/governance/proposal-reconcile.script.ts --fixture` both exit zero using the read-only commands documented in the quality guide."
  - "`bun run validate` and `bun run typecheck` exit zero. The guide distinguishes unavailable evidence from an empty queue and points to canonical DelendAI lifecycle operations."
- ledger: {"activeMs":342714,"agent":"gpt-6.2-sol","at":"2026-12-13T11:27:52.714Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-42f43d79-S4/export-governance-evidence-and-reconcile-landed","wallMs":342714}
- shipped-in: `8e9139af8edd`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at c8d5ff5aaf68, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 2/2: (1) Both ran in the review worktree at its current HEAD, which contains the re-delivery c8d5ff5aaf68 (integration merge of the same implementing unit): evidence-ex… (2) bun run validate PASS exit 0; bun run typecheck exit 0. The guide states at line 295 "A missing, invalid or stale input appears in `issues`. An unavailable uni… — S4 is documentation of the S1/S2 read-only reports; all four commands executed green in this unit and the guide lines verified against the current HEAD containing the re-delivery. Only docs/quality.md changed by this slice.

## dependency graph

```mermaid
graph LR
  S1["S1 active-unit + certified-SHA export"] --> S2["S2 exact merge-evidence reconciliation"]
  S2 --> S4["S4 read-only report documentation"]
  CI["x-b9199d6f certification record"] -. single CI source .-> S1
```

## risks

- **Incomplete external evidence:** the reports label unavailable or stale CLI/CI inputs and preserve an actionable recovery hint.
- **Over-aggressive reconciliation:** shared files can produce false status candidates. The engine requires exact proposal/slice file and shipped ancestry evidence and rejects ambiguous commit-message-only matches.

## notes

- This is a repository-visible governance adapter, not a DelendAI server implementation proposal.
- x-b9199d6f remains the only CI certification authority. This proposal consumes its machine-readable output and never rewrites or stores a second ledger.
- The proposal does not submit, review or close itself or any resulting work. Reconciliation output is evidence for a separate DelendAI lifecycle call.

## acceptance

- `bun test tools/scripts/governance/governance.spec.ts --bail` verifies stable unit totals, exact Git work-ref inventory and per-surface certified SHA without labeling individual refs as live ownership.
- `bun tools/scripts/governance/evidence-export.script.ts --fixture` emits deterministic synthetic evidence. Live mode reports missing, malformed and stale sources explicitly, with an optional existing CI receipt.
- `bun run typecheck` and `bun run validate` exit zero.
- `bun tools/scripts/governance/evidence-export.script.ts --fixture` and `bun tools/scripts/governance/proposal-reconcile.script.ts --fixture` both exit zero using the read-only commands documented in the quality guide.
- `bun run validate` and `bun run typecheck` exit zero. The guide distinguishes unavailable evidence from an empty queue and points to canonical DelendAI lifecycle operations.
- `bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` exits 0 and a synthetic delivered merge with a stale pending slice produces one exact reconciliation item citing the landed SHA and expected pending evidence.
- `bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` exits 0 and unrelated commits, message-only claims, unlanded WIP refs and ambiguous shared-file changes produce no transition recommendation.
- `bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` exits 0 and a stale in-review/done/ready mismatch is exported as a machine-readable advisory without mutating or transitioning the proposal.
- `bun tools/scripts/governance/proposal-reconcile.script.ts --fixture` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T21:18:38.127Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/c-42f43d79-all/review-backpressure-reconcile"}
