---
id: x-e0284f5f
title: "Keep the Preview shell language consistent from the first response"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T05:41:36.483Z
shipped-in:
  - "3bb53d323"
---

# x-e0284f5f — Keep the Preview shell language consistent from the first response

## goal

Render the direct Preview link's requested language in the document title, brand mode, description and accessible heading from first paint through hydration.

## why

At released candidate e405afd64, /?locale=es declares Spanish and localizes the banner control, but sends an English document title and English Preview heading and description. The client also initializes from browser or saved settings until it accepts a complete SDK deep link. The initial server and hydrated shell should use the same canonical strings and validate the same explicit locale preference.

## non-goals

- Redesign the shell or change the shared branding assets.
- Loosen validation of SDK example or execution parameters, or change persistence and theme defaults.

## slices

- global_gate: none

### S1 — Use one Preview chrome translation source before and after hydration
- **Status**: done
- **Files**: `new:libs/app-shell/preview-chrome.constant.ts`, `libs/app-shell/preview-chrome.component.tsx`, `libs/app-shell/preferences.service.ts`, `apps/preview/public/index.html`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/tests/preview.spec.ts`, `libs/app-shell/tests/navigation.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts libs/app-shell/tests/navigation.spec.ts --timeout 60000` verifies direct English and Spanish HTML before JavaScript, single canonical brand and title, safe fallback for missing or duplicate/unsupported locale, and no eager viewer or formatter imports."
  - "`bun test apps/docs/tests/shell-handoff.spec.ts --timeout 60000` continues to prove the complete selection after an explicit Docs launch, and `bun run typecheck` plus `bun run validate` pass without a second translation dictionary."
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @ba7d660
- criterion-evidence: 2 pass apps/docs/tests/shell-handoff.spec.ts @ba7d660
- ledger: {"activeMs":431471,"agent":"gpt-6-luna","at":"2026-12-15T05:53:58.471Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-e0284f5f-S1/preview-shell-locale","wallMs":431471}
- shipped-in: `53dd658b9272`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @ba7d660
- criterion-evidence: 2 pass apps/docs/tests/shell-handoff.spec.ts @ba7d660
- review-log: approved by gpt-5.6-luna — verified at 3bb53d323, validate exit 0 and tests 63/63 claimed, no recorded run cited; acceptance 2/2: (1) Exact source-focused locale cases passed: 3 tests, 28 assertions; full delivered Preview suite recorded 63 passing tests, 2 configured skips, 0 failures. (2) Docs handoff and full source gates passed in the delivered certification; shared PREVIEW_CHROME_TRANSLATIONS is the single translation source. — Independent Luna review of shipped locale fix 3bb53d323, with exact 53dd658b9 source proof and delivered full-suite evidence.

## acceptance

- `bun test apps/preview/tests/preview.spec.ts libs/app-shell/tests/navigation.spec.ts --timeout 60000` verifies direct English and Spanish HTML before JavaScript, single canonical brand and title, safe fallback for missing or duplicate/unsupported locale, and no eager viewer or formatter imports.
- `bun test apps/docs/tests/shell-handoff.spec.ts --timeout 60000` continues to prove the complete selection after an explicit Docs launch, and `bun run typecheck` plus `bun run validate` pass without a second translation dictionary.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T05:41:42.683Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-e0284f5f-all-G2/preview-shell-locale"}
