---
id: v-1c711333
title: "Load full size built-in photography on demand in the shared Preview client"
kind: perf
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T16:32:39.887Z
---

# v-1c711333 — Load full size built-in photography on demand in the shared Preview client

## goal

Build independently cacheable media chunks from the existing portable templates and load them for selection and visible thumbnails only. Preserve template fidelity, full resolution downloads and the previous document if a media request fails.

## why

The first editor request carries the media archives of all 23 templates before the user chooses one. This burdens both Pages and the local studio.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Defer gallery media through the common studio bundler and preserve selection integrity
- **Status**: review
- **DependsOn**: [f-fc33d192, x-b3c92cd4]
- **Files**: `apps/preview/src/server/client-build.service.ts`, `new:apps/preview/src/server/gallery-media.plugin.ts`, `apps/preview/src/client/template-gallery.registry.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/src/client/i18n.ui.ts`, `new:apps/preview/tests/gallery-media.spec.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: Derive the chunks from bundled template inputs. Use the existing chunk allowlist. Preserve imported archives and serialize no executable data.
- acceptance:
  - "Run `bun test apps/preview/tests/gallery-media.spec.ts` to verify startup bytes and media identity, and exercise real browser selection with the gallery hidden and visible."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `45485539a363`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/gallery-media.spec.ts` to verify startup bytes and media identity, and exercise real browser selection with the gallery hidden and visible.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":494291,"agent":"gpt-6.3-astra","at":"2026-12-30T16:32:46.290Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/v-1c711333-all/gallery-media","wallMs":494291}
