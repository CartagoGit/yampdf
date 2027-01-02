---
id: x-5ee20580
title: "Follow split Preview bundles and verify the shared copy contract"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:35:26.288Z
shipped-in:
  - "6f6f6708b2ed6cd320b305c573c85a67560c41aa"
---

# x-5ee20580 — Follow split Preview bundles and verify the shared copy contract

## goal

Exercise the real clipboard binding and the complete local client module graph served by the CLI.

## why

Preview splits shared and optional modules, so checks limited to app.js and a private copy implementation report false failures.

## non-goals

- No changes to the runtime or external publication.

## slices

- global_gate: none

### S1 — Follow split Preview bundles and verify the shared copy contract
- **Status**: done
- **Files**: `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/editor.spec.ts`
- **Gate**: type
- **Decisions**: Follow canonical chunk imports and check exact clipboard content and status via the public binding.
- acceptance:
  - "Run `bun test apps/preview/tests/editor.spec.ts apps/preview/tests/preview.spec.ts` and `bun run validate`."
- shipped-in: `70ed500c8760`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 6f6f6708b2ed, validate exit 0 and tests 75/77 claimed, no recorded run cited; acceptance 1/1: (1) PASS at review HEAD 0b299e79f2e57c3d58d6ef039f4bb6a69dd01bf5: 75 passed, 2 skipped, 1883 assertions; clipboard and canonical split-module checks passed; valida… — Verified at 6f6f6708b2ed, gate exit 0, 75/77 tests — Run `bun test apps/preview/tests/editor.spec.ts apps/preview/tests/preview.spec.ts` and `bun run validate`.: PASS at review HEAD 0b299e79f2e57c3d58d6ef039f4bb6a69dd01bf5: 75 passed, 2 skipped, 1883 assertions; clipboard and canonical split-module checks passed; validate exit 0

## acceptance

- Run `bun test apps/preview/tests/editor.spec.ts apps/preview/tests/preview.spec.ts` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":393911,"agent":"gpt-6.3-astra","at":"2026-12-30T17:35:31.817Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-5ee20580-all-G2/preview-contracts","wallMs":393911}
