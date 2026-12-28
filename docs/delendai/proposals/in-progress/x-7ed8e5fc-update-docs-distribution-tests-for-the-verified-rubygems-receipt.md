---
id: x-7ed8e5fc
title: "Update Docs distribution tests for the verified RubyGems receipt"
kind: fix
status: in-progress
type: proposal
track: docs
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T21:21:47.444Z
---

# x-7ed8e5fc — Update Docs distribution tests for the verified RubyGems receipt

## goal

Make the Docs distribution tests follow the canonical RubyGems publication receipt while retaining explicit coverage for the staged state before a receipt exists.

## why

Exact Docs CI run 52386980274 fails because distribution.spec.ts expects RubyGems to be staged and unpublished even though the canonical ledger now verifies RubyGems 0.1.3. The test should assert the public install shown by the live ledger and preserve the staged behavior with a receipt-absent fixture.

## non-goals

- No product or distribution behavior changes.
- No registry publication, deployment, or release changes.

## slices

- global_gate: none

### S1 — Assert RubyGems distribution from the canonical receipt
- **Status**: pending
- **Files**: `apps/docs/tests/distribution.spec.ts`, `apps/docs/tests/site-build.spec.ts`
- **Gate**: type
- **Decisions**: Assert the verified public installation from the canonical receipt in both real-ledger test paths, for English and Spanish. Preserve staged/no-public-install behavior with resolver fixture inputs lacking the Ruby receipt and published version. No product sources change.
- acceptance:
  - "`bun test apps/docs/tests/ libs/app-shell/tests/ tools/scripts/docs/playground-output.spec.ts --bail` exits 0."
  - "`bun run validate` exits 0."

## acceptance

- `bun test apps/docs/tests/ libs/app-shell/tests/ tools/scripts/docs/playground-output.spec.ts --bail` exits 0.
- `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-28T21:21:57.133Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-7ed8e5fc-all-G2/work"}
