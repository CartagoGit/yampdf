---
id: x-7f9150c9
title: "Center compact equal navigation targets across the Pages workspace"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T00:17:50.506Z
shipped-in:
  - "cd0ed69ba9590eed9540a4adada3301d65146ab5"
---

# x-7f9150c9 — Center compact equal navigation targets across the Pages workspace

## goal

Center equal-sized localized links between the brand and controls without stretching on wide screens. Fade only the shared surface and blur across the outer third of both bars, toward the page.

## why

The full width navigation stretches each of five destinations to fill all available space. This produces large gaps on ordinary and wide desktops.

## non-goals

- Keep the existing mobile drawer, keyboard support, transitions and header geometry.

## slices

- global_gate: none

### S1 — Size the navigation to a compact centered group and verify its bounds
- **Status**: done
- **DependsOn**: [x-2f0ed755, x-6a17ba2a]
- **Files**: `libs/app-shell/_workspace-navigation.scss`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/tests/content-layout.spec.ts`, `apps/downloads/src/styles/downloads.scss`
- **Gate**: type
- **Decisions**: Use shared responsive CSS rather than JS measurement. Retain all labels, focus targets and tablet fallback without overflow.
- acceptance:
  - "Run `bun test apps/docs/tests/site-shell.spec.ts` with all four locales and common phone, laptop and desktop widths."
  - "Run `bun run validate` after the browser checks."
- shipped-in: `b5b39fa038d3`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at cd0ed69ba959, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) All four locales passed common phone laptop and desktop navigation bounds, with 3 browser tests and 285 assertions. (2) Validate passed after the browser checks, including every four-locale, eleven-width shell layout case. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: ui-peer/logs/x-7f9150c9.log and validated db923be67

## acceptance

- Run `bun test apps/docs/tests/site-shell.spec.ts` with all four locales and common phone, laptop and desktop widths.
- Run `bun run validate` after the browser checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":604644,"agent":"gpt-6.3-astra","at":"2026-12-31T00:17:57.345Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-7f9150c9-all/compact-header","wallMs":604644}
