---
id: x-8e92f99c
title: "Keep Preview dropdown artwork connected during refresh"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T18:53:57.667Z
shipped-in:
  - "c6dd4f4e03a4"
---

# x-8e92f99c — Keep Preview dropdown artwork connected during refresh

## goal

Preserve rendered dropdown nodes whenever native inputs are unchanged.

## why

Studio refreshes identical native options while Chromium decodes their original-color SVGs, which detaches the image nodes and makes selectors unstable.

## non-goals

- Changing the dropdown visual design or Preview rendering cadence.

## slices

- global_gate: none

### S1 — Preserve dropdown nodes during identical refreshes
- **Status**: done
- **Files**: `libs/app-shell/dropdown.ui.ts`, `apps/preview/tests/dropdown.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck`."
  - "Run `bun test apps/preview/tests/dropdown.spec.ts` with Bun 1.4.3 to check decoded image identity during a live refresh and selection changes."
  - "Run `bun test apps/preview/tests/design.spec.ts -t 'language images'` with Bun 1.4.3 to verify connected and original images in Preview at 1440, 1280 and 390 pixels."
- shipped-in: `c6dd4f4e03a4`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at c6dd4f4e03a4, validate exit 0 and tests 27/27 claimed, no recorded run cited; acceptance 3/3: (1) Passed: .cache/yampdf/checkpoints/release-0.70.0/early-types.log exit 0. (2) Passed in exact combined early-design.log with Bun 1.4.3; dropdown live-refresh and identity checks included. (3) Passed in exact combined early-design.log with Bun 1.4.3 at 1440, 1280, and 390; three viewport cases. — Independent review found no defects. Exact combined run in early-design.log used pinned Bun 1.4.3 and passed 27 tests, 775 assertions, including dropdown and 1440/1280/390 language-image viewport checks; validate and typecheck logs passed.

## acceptance

- Run `bun run typecheck`.
- Run `bun test apps/preview/tests/dropdown.spec.ts` with Bun 1.4.3 to check decoded image identity during a live refresh and selection changes.
- Run `bun test apps/preview/tests/design.spec.ts -t 'language images'` with Bun 1.4.3 to verify connected and original images in Preview at 1440, 1280 and 390 pixels.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":227393,"agent":"gpt-6.2-sol","at":"2026-12-30T18:54:03.449Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-8e92f99c-all/stable-dropdown-refresh","wallMs":227393}
