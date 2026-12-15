---
id: x-687169e9
title: "Certify the shared shell in the full Preview suite"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T23:57:42.547Z
---

# x-687169e9 — Certify the shared shell in the full Preview suite

## goal

Certify actual shared preference colors and border in Preview, preserve the unframed workspace assertion, and verify BEM in the real shared and Preview module owners.

## why

Hosted Preview run 49419613933 and a focused local replay show assertions left behind by r-661b37a3: the studio expects transparent preference buttons, and the ownership test expects BEM nests in the old local shell stylesheet. Shared preference controls now deliberately use the accessible panel surface, while their wrapper and the Preview workbench remain transparent. The shared BEM shell is emitted from libs/app-shell/_chrome.scss.

## non-goals

- Keep the shared design tokens, the behavior of controls and the public package versions unchanged.

## slices

- global_gate: none

### S1 — Exercise the shared preference styles and their Sass ownership
- **Status**: pending
- **Files**: `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Check the enhanced preference buttons against the computed native select styles, and keep the unframed wrapper/workbench assertion. Read the actual shared shell alongside the Preview BEM modules without loosening the BEM admission rule.
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable|Sass entrypoint composes' --timeout 120000` passes the Sass ownership and 1440, 1280 and 390px browser cases."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `fd976461c197`

## acceptance

- `bun test apps/preview/tests/editor.spec.ts apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable|Sass entrypoint composes' --timeout 120000` passes the Sass ownership and 1440, 1280 and 390px browser cases.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":301000,"agent":"gpt-6-luna","at":"2026-12-14T23:57:48.560Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-687169e9-all-G2/certify-shared-preview-chrome","wallMs":301000}
