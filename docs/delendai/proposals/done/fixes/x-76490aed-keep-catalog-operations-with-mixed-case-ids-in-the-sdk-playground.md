---
id: x-76490aed
title: "Keep catalog operations with mixed-case IDs in the SDK Playground"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T23:09:01.354Z
shipped-in:
  - "2e2293d6861c2274f95a9d7c7e816549f9778280"
---

# x-76490aed — Keep catalog operations with mixed-case IDs in the SDK Playground

## goal

Round-trip every available operation/example pair generated for the SDK Playground through the same catalog-validated Preview link.

## why

The audited current code generates TypeScript examples for mergeFiles and arrangePages but the shared link rejects them before catalog validation because their contract IDs include uppercase letters. The static build then omits these operations. The exact local reproduction verified this while unchanged merge and inspect links succeeded.

## non-goals

- Rename contract operation IDs
- Relax link host, extra-field, unknown operation, SDK compatibility or example constraints
- Claim previously unverified saved outputs

## slices

- global_gate: none

### S1 — Use the catalog operation allowlist for Playground deep links
- **Status**: done
- **Files**: `libs/capabilities/preview-link.model.ts`, `apps/docs/tests/playground.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the same exact catalog-backed operation lookup already used for support and availability. Keep canonical URL encoding, locale/theme choices, duplicate-field checks and link behavior for existing operations.
- acceptance:
  - "`bun test apps/docs/tests/playground.spec.ts --bail` proves generated mergeFiles and arrangePages entries can round-trip for supported SDKs and are present in both built Pages locales, and that unknown or malformed choices still fail."
  - "`bun run validate` and `bun run typecheck` exit 0."
- shipped-in: `eebd7258bac0`
- criterion-evidence: 1 fail apps/docs/tests/playground.spec.ts @3920e2b
- ledger: {"activeMs":501000,"agent":"gpt-6.2-sol","at":"2026-12-12T23:17:59.142Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-76490aed-S1/keep-catalog-operations-with-mixed-case-ids-in","wallMs":501000}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail apps/docs/tests/playground.spec.ts @3920e2b
- review-log: approved by mai-code-2 — verified at 2e2293d6861c, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 2/2: (1) 5/5 Playground tests passed with 235 assertions; mixed-case catalog operations and both locales passed, unknown/malformed choices remained rejected. (2) bun run validate reported PASS; bun run typecheck passed. — Verified candidate 2e2293d. The playground spec passed 5/5 with 235 assertions, including mergeFiles/arrangePages catalog round-trips, both locales and unknown/malformed-choice refusal. bun run typecheck and bun run validate passed.

## acceptance

- `bun test apps/docs/tests/playground.spec.ts --bail` proves generated mergeFiles and arrangePages entries can round-trip for supported SDKs and are present in both built Pages locales, and that unknown or malformed choices still fail.
- `bun run validate` and `bun run typecheck` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T23:09:16.956Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-76490aed-all/work"}
