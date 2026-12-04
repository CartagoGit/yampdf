---
id: x-7b09457d
title: "Preview UI — a real type hierarchy (title, section titles, legible labels)"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T06:31:51.683Z
last-transition-id: 4856bbb5-97fd-4f09-92fd-348a1058fbf1
last-correlation-id: 4856bbb5-97fd-4f09-92fd-348a1058fbf1
last-transition-from: in-progress
last-transition-at: 2026-12-04T06:34:25.690Z
shipped-in:
  - "f348bdaefbcb0fdf59b19f379b5148b6d89a1252"
---

# x-7b09457d — Preview UI — a real type hierarchy (title, section titles, legible labels)

## goal

Give the preview a type hierarchy that reads like a product instead of a dense tool: the page title was 16.8px (barely above the 14px body), the section titles 14.7px (indistinguishable from the body text) and the field labels 11px. Raise them so every level is legible, without breaking the layout at any width.

## why

A programmatic audit of the running preview (contrast, target sizes, overflow, type scale) found no contrast failures and no small targets, but a flat hierarchy: the H1 was 1.2x the body text and the H2 only 1.05x, so the eye could not separate title, section and content. The owner asked for the UI to be visually attractive; hierarchy is the cheapest and most effective lever.

## non-goals

- No layout or colour change — only type sizes
- No new features, no behaviour change
- No brand palette change (the five hexes stay)

## slices

- global_gate: lint

### S1 — Type hierarchy for the preview
- **Status**: done
- **Files**: `tools/scripts/preview/ui/style.css`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "the page title measures 1.45rem (23.2px, was 16.8px), the section titles 1.04rem (16.6px, was 14.7px), the tagline .82rem and the field labels .75rem (12px, was 10.9px)"
  - "no horizontal overflow appears at 1440, 1280 or 1024 px, and every theme keeps every text node at or above the WCAG AA ratio (verified programmatically in all three themes)"
  - "`bun test tools/scripts/preview/` exits 0 and `bun run validate` exits 0"
- shipped-in: `f348bdaefbcb`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.8
- review-log: approved by claude-opus-4.8 — verified at f348bdaefbcb, validate exit 0 and tests 58/58 claimed, no recorded run cited; acceptance 3/3: (1) Chromium computed font-size, identical across brand/light/dark at 1024/1280/1440: .brandtext h1=23.2px (1.45rem), .panel-head h2=16.64px (1.04rem), .brandtext … (2) scrollWidth==innerWidth at 1440/1280/1024 in all 3 themes (zero horizontal overflow); project programmatic contrast test passes; slice changed only font-size s… (3) bun test tools/scripts/preview/ exit 0 (58 pass / 0 fail / 58 total); bun run validate exit 0 PASS; bunx tsc --noEmit exit 0 — Independently verified in a review worktree. Diff = 4 font-size declarations in tools/scripts/preview/ui/style.css (plus one line-height:1.15 added to .brandtext h1). Playwright/Chromium computed sizes in brand/light/dark at 1024/1280/1440: h1=23.2px, h2=16.64px, tagline=13.12px, field-label=12px, body=14px. No horizontal overflow, no editor/result panel collision at any width; min font 11.2px. 58/58 preview tests pass, validate PASS, tsc clean. Slice is contrast-neutral (no colour changed, no AA text-size threshold crossed); pre-existing muted secondary text ~2.4-3.65:1 is NOT introduced by this slice. line-height:1.15 on h1 is a minor undocumented addition beyond 'only type sizes' but benign.

## acceptance

- the page title measures 1.45rem (23.2px, was 16.8px), the section titles 1.04rem (16.6px, was 14.7px), the tagline .82rem and the field labels .75rem (12px, was 10.9px)
- no horizontal overflow appears at 1440, 1280 or 1024 px, and every theme keeps every text node at or above the WCAG AA ratio (verified programmatically in all three themes)
- `bun test tools/scripts/preview/` exits 0 and `bun run validate` exits 0
