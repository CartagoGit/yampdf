---
id: x-a53a54e7
title: "Preserve the selected Preview theme from the first paint"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T06:37:37.343Z
---

# x-a53a54e7 — Preserve the selected Preview theme from the first paint

## goal

Apply the one validated theme requested by a Preview deep link in the initial document and shared preference control, and preserve it when the browser app mounts.

## why

A real Spanish Docs handoff query for merge, Go, and dark theme initially serves lang=es, data-theme=brand. It only switches to dark after client capability discovery, creating a visible mismatched first render even though the locale is correct. The shell can reuse the existing theme catalog and the same query validation on both sides.

## non-goals

- Redesign or add themes, change the defaults for unlinked Preview entry, or change SDK operation/link admission.
- Write new cookies or preference storage as a side effect of a direct link.

## slices

- global_gate: none

### S1 — Render the linked theme using shared validated preferences
- **Status**: review
- **Files**: `libs/app-shell/preferences.service.ts`, `libs/app-shell/preferences.component.tsx`, `libs/app-shell/preview-chrome.component.tsx`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/tests/preview.spec.ts`, `apps/docs/tests/shell-handoff.spec.ts`, `libs/app-shell/tests/navigation.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts libs/app-shell/tests/navigation.spec.ts --timeout 60000` verifies the raw document and theme control agree for explicit brand/light/dark links, invalid/duplicated choices fall back safely, and direct Preview retains the choice after the editor mounts."
  - "`bun test apps/docs/tests/shell-handoff.spec.ts --timeout 60000` proves the complete Docs handoff applies locale and theme immediately before delivering the selected operation, SDK and example in the browser. Typecheck and validate pass."
- review-state: in_review
- review-implementer: gpt-6-luna
- shipped-in: `b091031a83e4`

## acceptance

- `bun test apps/preview/tests/preview.spec.ts libs/app-shell/tests/navigation.spec.ts --timeout 60000` verifies the raw document and theme control agree for explicit brand/light/dark links, invalid/duplicated choices fall back safely, and direct Preview retains the choice after the editor mounts.
- `bun test apps/docs/tests/shell-handoff.spec.ts --timeout 60000` proves the complete Docs handoff applies locale and theme immediately before delivering the selected operation, SDK and example in the browser. Typecheck and validate pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T06:37:47.257Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-a53a54e7-all-G2/work"}
