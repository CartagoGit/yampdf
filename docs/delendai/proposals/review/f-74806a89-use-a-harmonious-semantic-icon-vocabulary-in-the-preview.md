---
id: f-74806a89
title: "Use a harmonious semantic icon vocabulary in the preview"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T11:59:52.505Z
last-transition-id: 71c90328-6c88-4c6e-a7fa-a861e14d0f29
last-correlation-id: 71c90328-6c88-4c6e-a7fa-a861e14d0f29
last-transition-from: in-progress
last-transition-at: 2026-12-05T12:12:34.454Z
---

# f-74806a89 — Use a harmonious semantic icon vocabulary in the preview

## goal

Replace the preview's numeric section badges with a harmonized semantic SVG language and use the portfolio's exact Docker SVG in the owner footer, while preserving the current vanilla architecture, behavior, themes, and responsive layout.

## why

The preview currently uses 01 and 02 as boxed section markers, which reads like letter/number badges instead of a coherent interface. The Docker mark is also a locally approximated whale rather than the exact asset used by the owner's portfolio. A small icon-system pass should make section meaning immediate and keep YamPdf visually recognizable across the owner's projects.

## non-goals

- Do not change rendering, inspection, save, repeat, engine, network, or storage behavior.
- Do not add a runtime icon package, CDN request, framework, or font dependency.
- Do not replace the existing profile URLs or add links.
- Do not alter the established palette, themes, or responsive content hierarchy.
- Do not copy whole components from the portfolio; use its Docker SVG asset and shared visual treatment as the reference.

## slices

- global_gate: e2e

### S1 — Replace section badges and align the Docker profile icon
- **Status**: review
- **Files**: `tools/scripts/preview/ui/icons.ui.ts`, `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Use Lucide-style 24px stroke icons from the local reusable SVG registry for source and result sections, with no numeral text or enclosing number badge. Keep the icon-only heading treatment token-driven and accessible because the adjacent translated h2 carries the name. Reuse the exact portfolio Docker SVG path and #2496ed fill inline in the local profile registry so the preview remains offline-only. Keep all links, behavior, existing controls, and primary icon language unchanged.
- acceptance:
  - "`bun test tools/scripts/preview/preview.spec.ts tools/scripts/preview/design.spec.ts --bail` exits 0 and proves semantic section icons, exact Docker color/path, i18n, theme contrast, and owner-link contracts."
  - "`bunx tsc --noEmit` exits 0 after the icon vocabulary change."
  - "`bun run validate` exits 0 with repository conventions unchanged."
  - "Browser inspection at 1440px and 390px shows no numeric section badges, no control overlap, visible semantic icons, and the same Docker silhouette/color used by the portfolio."
- review-state: in_review
- review-implementer: mai-code-2
- shipped-in: `d357670930c5`

## acceptance

- `bun test tools/scripts/preview/preview.spec.ts tools/scripts/preview/design.spec.ts --bail` exits 0 and proves semantic section icons, exact Docker color/path, i18n, theme contrast, and owner-link contracts.
- `bunx tsc --noEmit` exits 0 after the icon vocabulary change.
- `bun run validate` exits 0 with repository conventions unchanged.
- Browser inspection at 1440px and 390px shows no numeric section badges, no control overlap, visible semantic icons, and the same Docker silhouette/color used by the portfolio.
