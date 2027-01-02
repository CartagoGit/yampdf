---
id: x-602f7e52
title: "Check public SDK documentation before running distribution consumers"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T13:36:42.969Z
shipped-in:
  - "52b8824b6fcd1d8b89773d9fc5869275bd3e0359"
---

# x-602f7e52 — Check public SDK documentation before running distribution consumers

## goal

Fail fast on unverifiable exact public package documentation before starting costly SDK installations and rendering.

## why

Lifecycle qualification currently completes the full installed consumer matrix before discovering permanent README, source or public Pages mismatches. Registry documentation for recorded publications can be proven independently. A public native asset without a recorded receipt remains a special case and must use freshly verified consumer evidence.

## non-goals

- No publication, acceptance bypass, reuse of local matrix JSON as an admission receipt, or change to the pinned release.

## slices

- global_gate: none

### S1 — Preflight exact package documentation and preserve successful live observations
- **Status**: done
- **Files**: `tools/scripts/release/engine/record-alpha-distribution.script.ts`, `tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`, `docs/versioning.md`
- **Gate**: type
- **Decisions**: Use the real existing public documentation observer before installing. Preserve observation identity on the same ledger commit, retain native fallback only from verified live consumer evidence, and never write the ledger on partial evidence.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`; prove that a documentation defect prevents any install, successful observations are not repeated when native evidence is deferred, and missing exact candidates fail before any live network work."
  - "Run `bun run typecheck` and `bun run validate`; retain current alpha and production gates."
- shipped-in: `52b8824b6fcd`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts @a9df6a9
- review-log: approved by mai-code-2-flash — verified at 52b8824b6fcd, validate exit 0 and tests 138/138 claimed, no recorded run cited; acceptance 2/2: (1) Focused Bun tests passed 138 cases and 1149 assertions, covering preinstall documentation failure, deferred native proof, and HEAD drift. (2) Reused typecheck and validate both exited 0, with no source changes outside docs/delendai/proposals during verification. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: alpha-revalidation/receipt.json and tests.log plus verified local gates on b8547bb31

## acceptance

- Run `bun test tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`; prove that a documentation defect prevents any install, successful observations are not repeated when native evidence is deferred, and missing exact candidates fail before any live network work.
- Run `bun run typecheck` and `bun run validate`; retain current alpha and production gates.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T13:36:51.042Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-602f7e52-all/distribution-docs-preflight"}
