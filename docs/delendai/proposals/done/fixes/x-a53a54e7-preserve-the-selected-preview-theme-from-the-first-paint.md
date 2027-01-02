---
id: x-a53a54e7
title: "Preserve the selected Preview theme from the first paint"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T06:37:37.343Z
shipped-in:
  - "3e658f188f1b35d7952b70589f8c4c1c7f51412e"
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
- **Status**: done
- **Files**: `libs/app-shell/preferences.service.ts`, `libs/app-shell/preferences.component.tsx`, `libs/app-shell/preview-chrome.component.tsx`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/tests/preview.spec.ts`, `apps/docs/tests/shell-handoff.spec.ts`, `libs/app-shell/tests/navigation.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts libs/app-shell/tests/navigation.spec.ts --timeout 60000` verifies the raw document and theme control agree for explicit brand/light/dark links, invalid/duplicated choices fall back safely, and direct Preview retains the choice after the editor mounts."
  - "`bun test apps/docs/tests/shell-handoff.spec.ts --timeout 60000` proves the complete Docs handoff applies locale and theme immediately before delivering the selected operation, SDK and example in the browser. Typecheck and validate pass."
- shipped-in: `b091031a83e4`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 3e658f188f1b, validate exit 0 and tests 39/41 claimed, no recorded run cited; acceptance 2/2: (1) Verified against exact merge 3e658f188f1b35d7952b70589f8c4c1c7f51412e: a fresh owned-worktree rerun passed 39, skipped 2, 0 failed across the two literal files… (2) A fresh owned-worktree rerun passed 1/1 with 6 expect calls and verified initial <html lang="es" data-theme="dark">, then browser-restored locale es, theme dar… — Approved exact first-parent delivery 987f59305a5367694552e92c7b124fb4a958cce3..3e658f188f1b35d7952b70589f8c4c1c7f51412e. Fresh reruns: literal Preview/navigation 39 pass, 2 skip, 0 fail, 768 assertions; literal Docs 1 pass, 6 assertions; typecheck PASS; validate PASS. Existing exact-current log 32/32, 2110 assertions; 2-theme focused rerun 2/2, 22 assertions; Docs rerun 1/1, 6 assertions. Earlier failed preview.spec attempt was unrelated auxiliary cleanup fixture before parent x-c7ec26b6 and is excluded.

## acceptance

- `bun test apps/preview/tests/preview.spec.ts libs/app-shell/tests/navigation.spec.ts --timeout 60000` verifies the raw document and theme control agree for explicit brand/light/dark links, invalid/duplicated choices fall back safely, and direct Preview retains the choice after the editor mounts.
- `bun test apps/docs/tests/shell-handoff.spec.ts --timeout 60000` proves the complete Docs handoff applies locale and theme immediately before delivering the selected operation, SDK and example in the browser. Typecheck and validate pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T06:37:47.257Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-a53a54e7-all-G2/work"}
