---
id: x-36465729
title: "Stabilize lazy template gallery focus and certify every thumbnail on scroll"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T16:53:06.461Z
---

# x-36465729 — Stabilize lazy template gallery focus and certify every thumbnail on scroll

## goal

Ensure keyboard focus stays visible during lazy thumbnail loading, and verify all images through actual scrolling.

## why

The hosted browser suite reports unreachable template controls and assumes offscreen thumbnails already loaded.

## non-goals

- No eager image downloads or reduced coverage.

## slices

- global_gate: none

### S1 — Stabilize lazy template gallery focus and certify every thumbnail on scroll
- **Status**: review
- **DependsOn**: [v-1c711333]
- **Files**: `apps/preview/tests/capabilities.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/src/client/styles/components/_templates.scss`
- **Gate**: type
- **Decisions**: Check reachability after layout and assert thumbnail integrity by traversing the gallery.
- acceptance:
  - "Run `bun test apps/preview/tests/design.spec.ts apps/preview/tests/capabilities.spec.ts` for affected gallery controls."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `f33e872d234a`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/design.spec.ts apps/preview/tests/capabilities.spec.ts` for affected gallery controls.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":411000,"agent":"gpt-6.3-astra","at":"2026-12-30T16:53:12.571Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-36465729-all/gallery-focus","wallMs":411000}
