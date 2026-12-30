---
id: x-48f6691f
title: "Keep rapid browser edits with their own template"
kind: fix
status: in-progress
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T12:57:25.521Z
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
- **Status**: pending
- **DependsOn**: [f-46a5815c]
- **Files**: `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/docs/tests/playground.spec.ts`
- **Gate**: type
- **Decisions**: Switch draft ownership after successful application and before the next browser input.
- acceptance:
  - "Run `bun test apps/docs/tests/playground.spec.ts apps/docs/tests/reader.spec.ts` and check immediate edits survive round trips without crossing templates."

## acceptance

- Run `bun test apps/docs/tests/playground.spec.ts apps/docs/tests/reader.spec.ts` and check immediate edits survive round trips without crossing templates.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-30T12:57:33.345Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-48f6691f-all/preview-drafts"}
