---
id: f-07984b5d
title: "Make the preview a branded interactive document studio"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T10:31:05.302Z
last-transition-id: e7a9e550-da94-49f4-8e89-477ab3b0caee
last-correlation-id: e7a9e550-da94-49f4-8e89-477ab3b0caee
last-transition-from: in-progress
last-transition-at: 2026-12-05T11:28:47.084Z
---

# f-07984b5d — Make the preview a branded interactive document studio

## goal

Rework the preview's visual shell into a recognizable, responsive YamPdf document studio using the established brand palette, local SVG iconography, multilingual labels, token-based themes, meaningful motion, and reusable UI primitives while preserving the existing vanilla TypeScript implementation and all preview behavior.

## why

The preview already has the right local rendering capabilities, but its shell reads as a generic two-card utility: text glyphs stand in for familiar tools, the brand is confined to a small favicon, and mobile/reflow behavior is not yet treated as a first-class workspace. The visual refresh should make the product recognizable against the owner's other tools while preserving every existing action and keeping the preview's vanilla TypeScript architecture.

## non-goals

- Do not change rendering, inspection, save, repeat, or engine behavior.
- Do not migrate the preview to React, Vue, Angular, Svelte, or Solid.
- Do not modify the core, bindings, release tooling, or unrelated optimization work.
- Do not copy or fork sibling-repository code or assets; use them only as references for interaction and brand consistency.
- Do not introduce remote icon, font, telemetry, or analytics requests.

## slices

- global_gate: e2e

### S1 — Build the reusable branded preview shell
- **Status**: review
- **Files**: `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/ui/app.ui.ts`, `tools/scripts/preview/ui/i18n.ui.ts`, `tools/scripts/preview/ui/footer.ui.ts`, `new:tools/scripts/preview/ui/icons.ui.ts`, `tools/scripts/preview/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep the existing vanilla HTML and TypeScript architecture; use one token-driven design system and reusable local SVG icon helpers instead of adding a framework or icon package. Reference the canonical favicon/logo from assets/branding, expose every visible label through en/es i18n, retain brand/light/dark themes, replace text glyph viewer controls with familiar icon controls plus accessible titles, treat the PDF result as the primary workspace, and preserve all existing render/save/repeat behavior. Use subtle purposeful motion and disable it under prefers-reduced-motion.
- acceptance:
  - "`bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves en/es, theme contrast, owner-link, icon, and preview shell contracts."
  - "`bunx tsc --noEmit` exits 0 after the visual-only UI refactor."
  - "`bun run validate` exits 0 with the repository conventions unchanged."
  - "Browser inspection at desktop and mobile viewports shows no horizontal overflow, overlapping controls, or clipped text, and reduced-motion behavior remains available."
- review-state: in_review
- review-implementer: mai-code-2
- shipped-in: `eca692bc1adf`

## acceptance

- `bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves en/es, theme contrast, owner-link, icon, and preview shell contracts.
- `bunx tsc --noEmit` exits 0 after the visual-only UI refactor.
- `bun run validate` exits 0 with the repository conventions unchanged.
- Browser inspection at desktop and mobile viewports shows no horizontal overflow, overlapping controls, or clipped text, and reduced-motion behavior remains available.
