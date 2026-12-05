---
id: x-e2eed17a
title: "Use Docker's current 2026 symbol in the preview footer"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T13:24:55.304Z
last-transition-id: 8a2d0f55-e8f3-4659-951f-437bd722adee
last-correlation-id: 8a2d0f55-e8f3-4659-951f-437bd722adee
last-transition-from: in-progress
last-transition-at: 2026-12-05T13:36:05.305Z
---

# x-e2eed17a — Use Docker's current 2026 symbol in the preview footer

## goal

Replace the preview footer's obsolete Docker whale with Docker's official 2026 symbol and render it at a compliant, legible size using the approved Base blue while preserving the rest of the footer layout and behavior.

## why

The footer currently reproduces the portfolio's older Simple Icons Docker mark (#2496ed, 24x24). Docker's official 2026 brand guidelines now define a different symbol with viewBox 0 0 1252 757.78 and the Base #6172FF colorway, with a 24px minimum symbol height. At 19px the old mark is not current, not the official silhouette, and loses container/whale detail. The preview should use the official current symbol and give its wider aspect ratio enough room without changing any link behavior.

## non-goals

- Do not modify the portfolio reference repository or its Docker assets.
- Do not change the Docker Hub URL, owner links, or footer navigation behavior.
- Do not change YamPdf themes, preview rendering, server endpoints, engine behavior, or storage.
- Do not introduce a remote image URL or runtime dependency; the official symbol remains embedded locally.
- Do not redesign other profile icons or the rest of the footer.

## slices

- global_gate: e2e

### S1 — Adopt the official Docker 2026 footer symbol
- **Status**: review
- **Files**: `tools/scripts/preview/ui/icons.ui.ts`, `tools/scripts/preview/ui/footer.ui.ts`, `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Source the exact current symbol path from Docker's official media-resources page (`#dk-symbol`): viewBox `0 0 1252 757.78` and one `currentColor` path. Render it locally with Base `#6172FF`, a 24px CSS height and preserved 1252:757.78 aspect ratio. Add a Docker-specific profile class so only that link grows horizontally; keep the other profile buttons and all links unchanged. Do not copy or modify the portfolio repository; it remains a reference for layout, but its #2496ed asset is explicitly not the current official mark.
- acceptance:
  - "`bun test tools/scripts/preview/preview.spec.ts tools/scripts/preview/design.spec.ts --bail` exits 0 and proves the official Docker path, Base color, symbol viewBox, 24px minimum height, URL, and footer behavior."
  - "`bunx tsc --noEmit` exits 0 after the Docker symbol change."
  - "`bun run validate` exits 0 with repository conventions unchanged."
  - "Browser inspection at 1440px and 390px shows the current Docker 2026 symbol with no distortion or footer overflow and a rendered height of at least 24px."
- review-state: in_review
- review-implementer: mai-code-2
- shipped-in: `4b2f4e02a191`

## acceptance

- `bun test tools/scripts/preview/preview.spec.ts tools/scripts/preview/design.spec.ts --bail` exits 0 and proves the official Docker path, Base color, symbol viewBox, 24px minimum height, URL, and footer behavior.
- `bunx tsc --noEmit` exits 0 after the Docker symbol change.
- `bun run validate` exits 0 with repository conventions unchanged.
- Browser inspection at 1440px and 390px shows the current Docker 2026 symbol with no distortion or footer overflow and a rendered height of at least 24px.
