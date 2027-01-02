---
id: x-50cf5f07
title: "Keep the Preview reader toolbar aligned when labels wrap"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T15:41:20.514Z
shipped-in:
  - "95252abe248d"
---

# x-50cf5f07 — Keep the Preview reader toolbar aligned when labels wrap

## goal

Keep the viewer toolbar on the editor control row at desktop widths even when the host font makes the controls wider.

## why

Hosted Preview CI at 62541444 reproduces the 1280px failure: editor controls top 156.15625px, viewer bar top 143.5px, and 12.65625px delta. The result viewer toolbar and caption can wrap within the fixed 48px result header row; centering their taller block moves the row upward. The previous compact Open PDF action did not prevent host-font-dependent wrapping.

## non-goals

- Change local PDF admission, reader publication, or generated-final return behavior.
- Relax the existing workbench alignment tolerance.
- Change application shell ownership or unrelated responsive layouts.

## slices

- global_gate: none

### S1 — Constrain desktop viewer toolbar wrapping and preserve browser geometry evidence
- **Status**: done
- **Files**: `apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: 
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` passes 1280px workbench alignment with the default Preview font and with a realistic wider sans-serif fallback applied in-browser, without changing the existing 1px alignment tolerance."
  - "`bun test apps/preview/tests/design.spec.ts --bail` verifies the desktop viewer toolbar remains a single fixed-height row and all controls remain horizontally reachable at 1280px and 1440px."
  - "`bun x tsc --noEmit` exits 0 and `bun run validate` passes."
- shipped-in: `95252abe248d`
- ledger: {"activeMs":48138,"agent":"gpt-6-luna","at":"2026-12-27T16:08:51.138Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-50cf5f07-S1/keep-the-preview-reader-toolbar-aligned-when","wallMs":48138}
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-6.2-sol
- review-log: approved by gpt-6.2-sol — verified at 95252abe248d, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) Fresh pinned-browser 1280px design acceptance passed with the default font and Arial and DejaVu Sans overrides; all still assert alignment within 1 px. (2) Fresh 1280px and 1440px design acceptance passed and measured one row, bounded bar and tool heights, horizontal overflow handling, and end of toolbar within re… (3) Typecheck and bun run validate passed in the review worktree. — Inspected CSS-only desktop fix and delivery merge ded6c3bdc. The separate historical PR run 52135331089 failed the private local PDF restoration test, not the toolbar geometry; x-a0012317 later addressed restoration and current hosted evidence verifies it.

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` passes 1280px workbench alignment with the default Preview font and with a realistic wider sans-serif fallback applied in-browser, without changing the existing 1px alignment tolerance.
- `bun test apps/preview/tests/design.spec.ts --bail` verifies the desktop viewer toolbar remains a single fixed-height row and all controls remain horizontally reachable at 1280px and 1440px.
- `bun x tsc --noEmit` exits 0 and `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-27T15:41:26.814Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-50cf5f07-all-G2/work"}
