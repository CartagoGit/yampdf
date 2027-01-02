---
id: x-57b18e10
title: "Preserve every source character in the Preview HTML overlay"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T15:05:34.877Z
shipped-in:
  - "e957e75d73d51fa957d3e9687ffbe5f8402c4b1d"
---

# x-57b18e10 — Preserve every source character in the Preview HTML overlay

## goal

The highlighted overlay displays exactly the text the user entered, including incomplete HTML and literal comparison operators.

## why

The real highlightHtml drops four benign escaped text cases at the plain-text advance. The current editor assertion detects the escaped delimiters of surrounding tags and passes despite losing characters between them.

## non-goals

- Change the source model, copy or export format
- Implement a complete HTML parser or alter trusted rendering decisions

## slices

- global_gate: none

### S1 — Keep literal angle brackets visible in the escaped overlay
- **Status**: done
- **Files**: `apps/preview/src/client/highlight.ui.ts`, `apps/preview/tests/editor.spec.ts`
- **Gate**: e2e
- **Decisions**: Advance past literal non-tag angle brackets and include them in the escaped text segment. Preserve tag token styles, HTML entity text, partial input and all use of escaping. Add exact decoded overlay comparisons rather than loose substring matches.
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts --bail` proves exact visible text for literal less-than, adjacent and trailing delimiters, normal tags and entity-looking input."
  - "`bun run typecheck` and `bun run validate` exit 0."
- shipped-in: `c77357313617`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at e957e75d73d5, validate exit 0 and tests 39/39 claimed, no recorded run cited; acceptance 2/2: (1) Ran once; 39 passed, 0 failed, 842 assertions, including HTML literal and incomplete angle brackets stay visible. (2) bun run typecheck exited 0; bun run validate exited 0 with validate: PASS. — Approved x-57b18e10 S1 at e957e75d73d5: editor spec 39/39 plus typecheck and validate.

## acceptance

- `bun test apps/preview/tests/editor.spec.ts --bail` proves exact visible text for literal less-than, adjacent and trailing delimiters, normal tags and entity-looking input.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":3123775,"agent":"gpt-6-luna","at":"2026-12-13T15:05:40.571Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-57b18e10-all/preserve-preview-editor-angle-brackets","wallMs":8645775}
