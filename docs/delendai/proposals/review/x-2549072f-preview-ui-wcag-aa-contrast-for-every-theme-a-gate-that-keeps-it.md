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
last-transition-id: 10a12292-8068-4329-bf1d-932a29df2e60
last-correlation-id: 10a12292-8068-4329-bf1d-932a29df2e60
last-transition-from: in-progress
last-transition-at: 2026-12-04T03:37:46.802Z
shipped-in:
  - "de4bea59c5440a0a28ed7d1b755a14981e8fda21"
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
- **Status**: done
- **Files**: `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/preview.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "the light theme's --muted (and the editor's plain-text token --tk-pn) is #5d6479, which measures 4.59:1 or better on every light surface (page, panel, panel-soft, viewer, code) and 5.36:1 on the page surface"
  - "a new preview gate test computes the WCAG ratio of every theme's --ink and --muted against every surface token and fails below 4.5:1 (negative proof: put the old #6a7188 back and the test must fail naming the theme and surface)"
  - "`bun test tools/scripts/preview/` exits 0 with no orphan engine processes, and `bun run validate` exits 0"
- shipped-in: `de4bea59c544`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-sonnet-4.6
- review-log: approved by claude-sonnet-4.6 — verified at de4bea59c544, validate exit 0 and tests 58/58 claimed, no recorded run cited; acceptance 3/3: (1) independently computed: #5d6479 vs surface #f6f4ee 5.36:1; vs panel #ffffff 5.89:1; vs panel-soft #faf8f3 5.55:1; vs surface-deep #ece8dd 4.81:1; vs viewer-bg … (2) confirmed: reverted to #6a7188 -> test fails 'light muted #6a7188 on surface #f6f4ee Expected: >= 4.5 Received: 4.409'. Renamed --muted token -> fails 'muted n… (3) 58/58 pass exit:0 (730ms); validate PASS exit:0; test:fixtures 7/7 PASS exit:0; tsc --noEmit exit:0; no orphan chrome processes

## acceptance

- the light theme's --muted (and the editor's plain-text token --tk-pn) is #5d6479, which measures 4.59:1 or better on every light surface (page, panel, panel-soft, viewer, code) and 5.36:1 on the page surface
- a new preview gate test computes the WCAG ratio of every theme's --ink and --muted against every surface token and fails below 4.5:1 (negative proof: put the old #6a7188 back and the test must fail naming the theme and surface)
- `bun test tools/scripts/preview/` exits 0 with no orphan engine processes, and `bun run validate` exits 0
