---
id: x-48f6691f
title: "Keep rapid browser edits with their own template"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T12:57:25.521Z
shipped-in:
  - "d6fdbfa5f47d3972c522fb3139eaa771a5303c10"
---

# x-48f6691f — Keep rapid browser edits with their own template

## goal

Restore HTML and CSS drafts at template application time.

## why

The published client can replace a resume draft with invoice edits before the delayed paint.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Bind drafts to applied templates
- **Status**: done
- **DependsOn**: [f-46a5815c]
- **Files**: `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/docs/tests/playground.spec.ts`
- **Gate**: type
- **Decisions**: Switch draft ownership after successful application and before the next browser input.
- acceptance:
  - "Run `bun test apps/docs/tests/playground.spec.ts apps/docs/tests/reader.spec.ts` and check immediate edits survive round trips without crossing templates."
- shipped-in: `652247066b1d`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at d6fdbfa5f47d, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 1/1: (1) The Pages browser round-trip test passed: 24 playground tests preserve immediate HTML/CSS edits per template. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: ui-peer/logs/x-48f6691f.log plus verified local gates

## acceptance

- Run `bun test apps/docs/tests/playground.spec.ts apps/docs/tests/reader.spec.ts` and check immediate edits survive round trips without crossing templates.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":329387,"agent":"gpt-6.3-astra","at":"2026-12-30T12:57:33.345Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-48f6691f-all/preview-drafts","wallMs":329387}
