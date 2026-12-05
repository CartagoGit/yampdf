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
- **Status**: pending
- **Files**: `tools/scripts/preview/ui/icons.ui.ts`, `tools/scripts/preview/ui/footer.ui.ts`, `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the exact current Docker 2026 symbol geometry from the official #dk-symbol, but render it through the footer's common profile-icon styling: currentColor, 19x19 SVG box, 36x36 link control, and no Docker-specific class or size rule.
- acceptance:
  - "`bun test tools/scripts/preview/preview.spec.ts tools/scripts/preview/design.spec.ts --bail` exits 0 and proves the official Docker path, Base color, symbol viewBox, 24px minimum height, URL, and footer behavior."
  - "`bunx tsc --noEmit` exits 0 after the Docker symbol change."
  - "`bun run validate` exits 0 with repository conventions unchanged."
  - "Browser inspection at 1440px and 390px shows the current Docker 2026 symbol with no distortion or footer overflow and a rendered height of at least 24px."
- review-state: changes_requested
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: requested_changes by gpt-6-luna — The delivery does not meet the 24px rendered-height acceptance item, and it does not prove the required Base color. Where: tools/scripts/preview/ui/style.css sets .f-link .profile-icon to 19px by 19px; tools/scripts/preview/ui/icons.ui.ts removes #6172FF in favor of currentColor, while preview.spec.ts and design.spec.ts assert currentColor and 19px styling instead of Base color and a 24px minimum. Reproduce: run the accepted Bun test command (it passes 44/44), then inspect the footer in the headless browser at 1440px and 390px; the symbol's preserved 1252:757.78 aspect ratio makes its painted height about 11.5px. The footer has no visible overflow at either width, but the icon is below 24px and is not Base blue. What must hold to approve: restore a Base-colored Docker symbol with a painted height of at least 24px at both viewport widths, and make the tests assert both conditions while preserving the official path, URL, and footer behavior.
- review-attribution: mai-code-2 from commit d7ce9900c2b3 names refs/heads/wip/create/mai-code-2/x-e2eed17a-all/docker-2026-symbol (d7ce9900c2b37abf94b9890b766ebe2cbfef8434), opened by gpt-6-luna

## acceptance

- `bun test tools/scripts/preview/preview.spec.ts tools/scripts/preview/design.spec.ts --bail` exits 0 and proves the official Docker path, Base color, symbol viewBox, 24px minimum height, URL, and footer behavior.
- `bunx tsc --noEmit` exits 0 after the Docker symbol change.
- `bun run validate` exits 0 with repository conventions unchanged.
- Browser inspection at 1440px and 390px shows the current Docker 2026 symbol with no distortion or footer overflow and a rendered height of at least 24px.
