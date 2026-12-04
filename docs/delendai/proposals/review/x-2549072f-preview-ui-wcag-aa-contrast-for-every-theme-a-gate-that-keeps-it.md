---
id: x-2549072f
title: "Preview UI — WCAG AA contrast for every theme + a gate that keeps it"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T03:23:39.782Z
last-transition-id: 4c018109-7ba8-4e89-a6a4-57a4a27be484
last-correlation-id: 4c018109-7ba8-4e89-a6a4-57a4a27be484
last-transition-from: in-progress
last-transition-at: 2026-12-04T03:24:51.885Z
---

# x-2549072f — Preview UI — WCAG AA contrast for every theme + a gate that keeps it

## goal

Make every preview theme legible to WCAG AA and keep it that way: the muted ink of the light theme sat at 4.41:1 on the page surface and 3.78:1 on the PDF viewer background — below the 4.5:1 that small text needs. The muted token is darkened to #5d6479 (4.59:1 on the darkest light surface, 5.36:1 on the page), and a new gate test measures every theme's ink and muted against every surface it can land on.

## why

The owner asked for the product to be reviewed down to the last detail, including the UX/UI. A programmatic contrast audit of the running preview (both themes, every text node) found the light theme's muted text below AA — the kind of detail that is invisible in a screenshot and permanent once shipped. The fix is one token plus a gate that computes the ratios, so the next palette tweak cannot silently regress legibility.

## non-goals

- No layout or typography redesign — this is a contrast correction only
- No change to the brand palette (#0A1E5E #3FE0D0 #F7F0E3 #2E6FD8 #E63946) or to the dark and brand themes, which already clear AA
- No product behaviour change

## slices

- global_gate: lint

### S1 — Light theme muted ink to AA + contrast gate
- **Status**: review
- **Files**: `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/preview.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "the light theme's --muted (and the editor's plain-text token --tk-pn) is #5d6479, which measures 4.59:1 or better on every light surface (page, panel, panel-soft, viewer, code) and 5.36:1 on the page surface"
  - "a new preview gate test computes the WCAG ratio of every theme's --ink and --muted against every surface token and fails below 4.5:1 (negative proof: put the old #6a7188 back and the test must fail naming the theme and surface)"
  - "`bun test tools/scripts/preview/` exits 0 with no orphan engine processes, and `bun run validate` exits 0"
- review-state: in_review
- review-implementer: qwen-4-max
- shipped-in: `de4bea59c544`

## acceptance

- the light theme's --muted (and the editor's plain-text token --tk-pn) is #5d6479, which measures 4.59:1 or better on every light surface (page, panel, panel-soft, viewer, code) and 5.36:1 on the page surface
- a new preview gate test computes the WCAG ratio of every theme's --ink and --muted against every surface token and fails below 4.5:1 (negative proof: put the old #6a7188 back and the test must fail naming the theme and surface)
- `bun test tools/scripts/preview/` exits 0 with no orphan engine processes, and `bun run validate` exits 0
