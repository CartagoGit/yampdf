---
id: x-94aaeb18
title: "Harden the static Preact docs experience and dev entry point"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T14:11:22.728Z
---

# x-94aaeb18 — Harden the static Preact docs experience and dev entry point

## goal

Complete the migrated docs UX without changing Preview or adding another frontend stack.

## why

The landed Preact migration preserves static routes and matrix facts, but review identified a non-serving dev command, locale links that reset distribution pages to home, incomplete three-theme persistence, duplicated generated CSS, compressed presentation source and tests that inspect stale output. These are bounded follow-up correctness and usability gaps.

## non-goals

- Do not change Preview source or deployment workflows.
- Do not add another frontend framework or runtime service.
- Do not alter release matrix semantics or package publication behavior.

## slices

- global_gate: none

### S1 — Repair docs development, navigation, themes and generated-output tests
- **Status**: review
- **Files**: `apps/docs/package.json`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/components/distribution-page.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/site-build.spec.ts`
- **Gate**: e2e
- **Decisions**: Serve docs dev through the existing Bun toolchain with a bounded local static server or equivalent documented entry, preserving DOCS_BASE. Switch locale links on the current route, persist light/dark/brand themes without probing localhost, emit CSS once as a local asset and have generated-output tests invoke fresh default and /yampdf builds before asserting routes and links. Keep components readable and styles organized with BEM names while preserving the existing brand palette and reduced-motion behavior.
- acceptance:
  - "`bun run docs:dev` serves the generated docs locally and the focused static smoke test reaches the default and /yampdf routes."
  - "`bun test apps/docs/tests --bail` proves fresh default/base builds, same-route locale links, all three themes, local assets and matrix facts."
  - "`bun run docs:build`, `DOCS_BASE=/yampdf bun run docs:build`, `bun run typecheck`, and `bun run validate` exit zero."
- ledger: {"activeMs":868625,"agent":"gpt-5.6-luna","at":"2026-12-12T14:53:16.625Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-94aaeb18-S1/harden-the-static-preact-docs-experience-and-dev","wallMs":2001625}
- shipped-in: `139d66438832`
- review-state: in_review
- review-implementer: gpt-5.6-luna

## acceptance

- `bun run docs:dev` serves the generated docs locally and the focused static smoke test reaches the default and /yampdf routes.
- `bun test apps/docs/tests --bail` proves fresh default/base builds, same-route locale links, all three themes, local assets and matrix facts.
- `bun run docs:build`, `DOCS_BASE=/yampdf bun run docs:build`, `bun run typecheck`, and `bun run validate` exit zero.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-12T14:11:37.861Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-94aaeb18-all/work"}
