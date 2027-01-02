---
id: x-fe9c19c4
title: "Require exact public alpha distribution evidence before entering beta"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T14:04:55.641Z
shipped-in:
  - "e211e13a273861271d98e7a278115e9c6ce3b8cb"
---

# x-fe9c19c4 — Require exact public alpha distribution evidence before entering beta

## goal

Make the first beta promotion and tagging enforce the roadmap requirement for exact public consumer and documentation evidence.

## why

The release tool and tag writer invoke distribution admission for alpha and production but skip beta. The recorder also rejects an alpha predecessor, so verified alpha packages cannot currently supply a distinct beta transition receipt.

## non-goals

- No change to the pinned pre-alpha candidate or publication authorization. Do not equate public distribution evidence with the full beta readiness roadmap, platform matrix, performance budgets or security review.

## slices

- global_gate: none

### S1 — Require and record the distinct beta public distribution receipt
- **Status**: done
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/alpha-distribution-gate.service.ts`, `tools/scripts/release/engine/record-alpha-distribution.script.ts`, `tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts`, `tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/package/public-distribution-matrix.spec.ts`, `docs/versioning.md`
- **Gate**: type
- **Decisions**: Reuse the existing exact public receipt validator and live recorder. Require betaDistributionEvidence for the latest recorded alpha, keep existing alpha/production receipts independent, and do not requalify routine beta patches against a different predecessor.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/package/public-distribution-matrix.spec.ts`; prove exact alpha-to-beta evidence, rejection of missing or changed proof, independent ledger keys and guarded promotion and tagging."
  - "Run `bun run typecheck` and `bun run validate`; preserve pre-alpha and production release behavior."
- shipped-in: `e211e13a2738`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts,tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts,tools/scripts/release/engine/tests/release_gates.spec.ts,tools/scripts/package/public-distribution-matrix.spec.ts @208dab6
- review-log: approved by mai-code-2-flash — verified at e211e13a2738, validate exit 0 and tests 138/138 claimed, no recorded run cited; acceptance 2/2: (1) Focused Bun tests passed 138 cases and 1149 assertions, covering exact alpha-to-beta evidence, ledger keys, changed proof rejection, promotion and tagging. (2) Reused typecheck and validate both exited 0, preserving pre-alpha and production lifecycle behavior and later numeric policy handling. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: alpha-revalidation/receipt.json and tests.log plus verified local gates on b8547bb31

## acceptance

- Run `bun test tools/scripts/release/engine/tests/alpha-distribution-gate.spec.ts tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/package/public-distribution-matrix.spec.ts`; prove exact alpha-to-beta evidence, rejection of missing or changed proof, independent ledger keys and guarded promotion and tagging.
- Run `bun run typecheck` and `bun run validate`; preserve pre-alpha and production release behavior.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T14:05:03.354Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-fe9c19c4-all/beta-public-distribution-evidence"}
