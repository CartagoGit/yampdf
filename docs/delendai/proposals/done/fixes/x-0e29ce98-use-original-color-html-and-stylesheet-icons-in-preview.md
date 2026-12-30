---
id: x-0e29ce98
title: "Use original-color HTML and stylesheet icons in Preview"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T18:41:56.769Z
shipped-in:
  - "27c3c0a35860ff4836c2e2515d5b6b7b4bdf7a11"
---

# x-0e29ce98 — Use original-color HTML and stylesheet icons in Preview

## goal

Show the same pinned Devicon artwork in the CLI and Pages editor.

## why

The editor still recolors obsolete monochrome glyphs with theme masks while the SDK uses original language artwork.

## non-goals

- Changing the SDK catalog or the stylesheet compilation flow.

## slices

- global_gate: none

### S1 — Share original-color editor and SDK artwork
- **Status**: done
- **Files**: `assets/languages/SOURCE.md`, `new:assets/languages/html5.svg`, `new:assets/languages/css3.svg`, `new:assets/languages/sass.svg`, `new:assets/languages/less.svg`, `del:assets/preview/icons/c.svg`, `del:assets/preview/icons/css3.svg`, `del:assets/preview/icons/html5.svg`, `del:assets/preview/icons/javascript.svg`, `del:assets/preview/icons/less.svg`, `del:assets/preview/icons/php.svg`, `del:assets/preview/icons/python.svg`, `del:assets/preview/icons/sass.svg`, `del:assets/preview/icons/typescript.svg`, `libs/app-shell/language-icons.constant.ts`, `libs/app-shell/dropdown.ui.ts`, `libs/app-shell/_select.scss`, `libs/app-shell/tests/language-icons.spec.ts`, `apps/preview/src/client/icons.ui.ts`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/operation-sdk-example.ui.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/reader.spec.ts`, `apps/preview/tests/dropdown.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck`."
  - "Run `bun test libs/app-shell/tests/language-icons.spec.ts apps/preview/tests/dropdown.spec.ts`."
  - "Run `bun test apps/preview/tests/design.spec.ts -t 'language images'` and `bun test apps/docs/tests/reader.spec.ts -t 'compiled CLI studio opens a local PDF'` to verify loading, theme rendering and the Pages base path."
  - "Run `bun test apps/preview/tests/preview.spec.ts -t 'language artwork'` and `bun tools/scripts/ci/workflows.script.ts`."
- shipped-in: `be8fb0fa2cb3`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 27c3c0a35860, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 4/4: (1) Implementer reports successful TypeScript gate on this delivery. (2) Independent rerun on the merge passed 7 tests and 413 assertions. All four new SVGs also matched the pinned upstream revision byte-for-byte via cmp. (3) Reviewed browser checks for decoded original images, no CSS filters or masks, nested Pages URLs and copied bytes. Implementer reports CLI 1440/1280/390 and Pag… (4) Reviewed CLI same-byte and removed-path 404 tests reported passing. Independently reran CI workflow audit successfully. Verified language assets in Preview rel… — Reviewed the first-parent diff, original Devicon bytes, nested asset paths, removed masks and preloads, CLI packaging and CI consumers. Seven independently rerun tests passed. Implementer also reported validate exit zero and full browser coverage.

## acceptance

- Run `bun run typecheck`.
- Run `bun test libs/app-shell/tests/language-icons.spec.ts apps/preview/tests/dropdown.spec.ts`.
- Run `bun test apps/preview/tests/design.spec.ts -t 'language images'` and `bun test apps/docs/tests/reader.spec.ts -t 'compiled CLI studio opens a local PDF'` to verify loading, theme rendering and the Pages base path.
- Run `bun test apps/preview/tests/preview.spec.ts -t 'language artwork'` and `bun tools/scripts/ci/workflows.script.ts`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":241820,"agent":"gpt-6.2-sol","at":"2026-12-30T18:42:02.918Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-0e29ce98-all/preview-style-icons","wallMs":241820}
