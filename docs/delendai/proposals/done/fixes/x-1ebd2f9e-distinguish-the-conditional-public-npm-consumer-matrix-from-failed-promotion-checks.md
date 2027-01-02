---
id: x-1ebd2f9e
title: "Distinguish the conditional public npm consumer matrix from failed promotion checks"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T19:51:36.879Z
shipped-in:
  - "93c00978ba699ecac3492d3f0ca9d534aeac8dd2"
---

# x-1ebd2f9e — Distinguish the conditional public npm consumer matrix from failed promotion checks

## goal

Permit a skipped, unexpanded public npm matrix only after its own successful admission in the same workflow run. Retain all mandatory certification checks.

## why

PR 111 merged after all required checks passed. The tag engine rejected the correctly inactive public npm consumer matrix for a push with no new public receipt.

## non-goals

- No changes to package credentials, released artifacts, stage policy, certification coverage or required checks.

## slices

- global_gate: none

### S1 — Verify public consumer admission and skipped matrix provenance
- **Status**: done
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`
- **Gate**: type
- **Decisions**: Read the conditional job name from the canonical workflow. Require an exact same-run admission before accepting its skipped matrix. Reject unexpected skips and all failures.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts` with missing, foreign, failed and successful admission checks. Verify the exact promotion checks from GitHub."
- shipped-in: `995318315ab1`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 93c00978ba69, validate exit 0 and tests 244/244 claimed, no recorded run cited; acceptance 1/1: (1) Retained af8c36f90 replay accepted 32 exact PR 137 promotion checks; the Public npm matrix SKIPPED only with the same-run SUCCESS admission at run 52910652802. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer05-tests.log and peer05-replay.log 32 exact PR 137 checks accepted

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts` with missing, foreign, failed and successful admission checks. Verify the exact promotion checks from GitHub.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":420079,"agent":"gpt-6.3-astra","at":"2026-12-29T19:51:51.233Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-1ebd2f9e-all/npm-receipt-gate","wallMs":420079}
