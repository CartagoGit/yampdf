---
id: x-acf26173
title: "Refresh the row selector when users choose a bundled data preset"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T01:47:35.095Z
shipped-in:
  - "3074b1a2184cb0ac340d40e50b2f97d05faa3f66"
---

# x-acf26173 — Refresh the row selector when users choose a bundled data preset

## goal

Make the same row controls available after picking a real preset as after typing into the data editor, in both Pages and local Preview.

## why

Choosing invoice-research in the Spanish Pages dropdown populated two rows but left the selector hidden because no input event was dispatched.

## non-goals

- Do not execute user callbacks or change worker operations.

## slices

- global_gate: none

### S1 — Synchronize row choices with programmatic data updates and exercise the real preset picker
- **Status**: done
- **DependsOn**: [f-a008a146]
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/docs/tests/studio-data-variant.spec.ts`, `apps/preview/tests/data-variant-preview.browser.spec.ts`, `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Refresh from the authoritative synchronized state. Cover preset selection without synthetic textarea input, changing rows and source export in the browser.
- acceptance:
  - "Run `bun test apps/docs/tests/studio-data-variant.spec.ts apps/preview/tests/data-variant-preview.browser.spec.ts` with a pinned browser. Verify the second bundled invoice row is available without editing JSON."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `7015f464aec2`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 3074b1a2184c, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Preset test passed on pinned browser: invoice-research exposes two bundled rows and selecting the second paints its invoice content. (2) Typecheck and validate passed with the shipped merge, and no runtime or source callback behavior changed. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: ui-peer/logs/x-acf26173.log and validated db923be67

## acceptance

- Run `bun test apps/docs/tests/studio-data-variant.spec.ts apps/preview/tests/data-variant-preview.browser.spec.ts` with a pinned browser. Verify the second bundled invoice row is available without editing JSON.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":387396,"agent":"gpt-6.3-astra","at":"2026-12-31T01:47:40.588Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-acf26173-all/preset-rows","wallMs":387396}
