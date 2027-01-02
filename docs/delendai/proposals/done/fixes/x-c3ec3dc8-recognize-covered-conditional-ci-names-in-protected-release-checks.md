---
id: x-c3ec3dc8
title: "Recognize covered conditional CI names in protected release checks"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T14:16:05.758Z
shipped-in:
  - "64670142c3c6"
---

# x-c3ec3dc8 — Recognize covered conditional CI names in protected release checks

## goal

Allow an exact certified release candidate to proceed when GitHub includes conditionally skipped MCP and offline platform checks alongside the successful release checks.

## why

Protected PR #45 includes the exact develop push checks. Run 49119650170 carries a successful exact all-surface certificate, yet the implemented release assertion rejects its actual skipped mcp-suite and matrix display names. The check lists come from certified GitHub runs and need consistent eligibility rules.

## non-goals

- Bypass failed, cancelled, pending or unknown skipped checks
- Relax exact head, artifact, or protected branch requirements
- Change package publication policy

## slices

- global_gate: none

### S1 — Use the certification surfaces and actual CI job names for covered skips
- **Status**: done
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`
- **Gate**: type
- **Decisions**: Derive eligible conditional names from the existing declaration of certification surfaces and the corresponding workflow display labels. Unknown skips and registered failures must still be refused. Retain the exact check run and certificate verification before any promotion or tags. Add regression evidence using the actual matrix parent label as returned by GitHub.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` verifies legitimate conditional skips shown under MCP and native platform matrix labels, and rejects unexpected skips, failures, pending checks, absent gates and stale runs."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/release_gates.spec.ts @784aee0
- ledger: {"activeMs":186231,"agent":"gpt-6.2-sol","at":"2026-12-13T14:21:07.231Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c3ec3dc8-S1/recognize-covered-conditional-ci-names-in","wallMs":186231}
- shipped-in: `c3cc1ca5e69f`
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/release_gates.spec.ts @784aee0
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/release_gates.spec.ts @784aee0
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/release_gates.spec.ts @784aee0
- review-log: approved by mai-code-2-flash — verified at 64670142c3c6, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g14, same ref; recreated once by housekeeping with identical code) at its current HE… (2) bun run typecheck exit 0; bun run validate PASS exit 0 in the review worktree. — Delivered substance verified: eligible conditional names derive from the certification-surface declaration plus workflow display labels; unknown skips and registered failures are still refused (proven rows above); the exact check run and certificate verification remain ahead of any promotion/tag step (promotion/open rows green). Non-goals hold: no bypass of failed/cancelled/pending/unknown skips, no relaxation of exact head/artifact/protected-branch requirements, no publication-policy change (only tools/scripts/release/release.script.ts + release_gates.spec.ts). The implementation-time criterion-evidence fail line @784aee0 was a WIP record at an intermediate commit. The re-delivery 64670142c3c6 is the integration merge of the same implementing unit and my test tree contains it. Claim sits on wip/review/mai-code-2-flash/batch-all-G14/verdicts for session mai-12122205.

## acceptance

- `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` verifies legitimate conditional skips shown under MCP and native platform matrix labels, and rejects unexpected skips, failures, pending checks, absent gates and stale runs.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T14:16:17.173Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-c3ec3dc8-all/work"}
