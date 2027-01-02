---
id: x-49770d69
title: "Observe exact npm publication dispatch and safely recover stalled workflow scheduling"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T18:57:43.443Z
shipped-in:
  - "7a93048a919a3e44c3692d55ac56fd95ee543a00"
---

# x-49770d69 — Observe exact npm publication dispatch and safely recover stalled workflow scheduling

## goal

Give the release command a truthful, mechanical view of the exact OIDC npm dispatch, jobs, terminal receipt and safe recovery when GitHub never schedules the accepted workflow.

## why

Release v0.38.0 at feec4a1e main successfully dispatched run50663690281 but GitHub returned queued with zero jobs for more than 12 minutes. Cancel reported already completed; rerun reported running; force-cancel reported not queued. A second exact same-group dispatch50664938614 also queued with zero jobs. This is external scheduling inconsistency, not a proven package failure. Operators need durable exact run identity and bounded observable state without publishing blindly or claiming success.

## non-goals

- Do not bypass OIDC, environment protection, exact certified main/tag/receipt verification or publish any other registry.
- Do not automatically launch unbounded duplicate workflows or infer a GitHub internal cause from a queued state.

## slices

- global_gate: none

### S1 — Record and query exact dispatch status with bounded safe retry
- **Status**: done
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Reuse dispatchNpmRelease exact tag/main guard and GitHub workflow run API; capture returned run identity or reconcile exact workflow/head/input identity and compare status/jobs/registry observation. Expose a mechanical status/read-only command and explicit safe recovery only on confirmed terminal no-publication or a distinct API-confirmed safe state; never treat stale metadata as permission for concurrent publication. Preserve OIDC idempotency and separate registry receipt, record meaningful actionable queue contradictions.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail`; cover accepted dispatch with zero queued jobs, contradictory cancel/rerun status, terminal failure without publication, success with exact receipt, and already-published version; prove no unbounded duplicate dispatch or invented success."
  - "Run `bun run typecheck` and `bun run validate`; document exact status and retry commands with credentials omitted."
- shipped-in: `b67f041fcfe4`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 7a93048a919a, validate exit 0 and tests 90/90 claimed, no recorded run cited; acceptance 2/2: (1) PASS: 90 tests passed, 0 failed. (2) PASS: typecheck and validate both exited 0 in the complete checkout.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail`; cover accepted dispatch with zero queued jobs, contradictory cancel/rerun status, terminal failure without publication, success with exact receipt, and already-published version; prove no unbounded duplicate dispatch or invented success.
- Run `bun run typecheck` and `bun run validate`; document exact status and retry commands with credentials omitted.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1344608,"agent":"gpt-6.2-sol","at":"2026-12-20T18:57:50.720Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-49770d69-all-G20/npm-publication-dispatch-status-recovery","wallMs":1344608}
