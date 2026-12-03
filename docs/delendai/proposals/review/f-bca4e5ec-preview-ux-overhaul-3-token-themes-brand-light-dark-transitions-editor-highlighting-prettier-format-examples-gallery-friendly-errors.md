---
id: f-bca4e5ec
title: "Preview UX overhaul: 3 token themes (brand/light/dark), transitions, editor highlighting + Prettier format, examples gallery, friendly errors"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T10:58:02.635Z
last-transition-id: ac861e53-533f-4edd-b3dd-4414fbb8a93b
last-correlation-id: ac861e53-533f-4edd-b3dd-4414fbb8a93b
last-transition-from: in-progress
last-transition-at: 2026-12-03T11:39:25.049Z
shipped-in:
  - "5adb5f7a14c3"
---

# f-bca4e5ec — Preview UX overhaul: 3 token themes (brand/light/dark), transitions, editor highlighting + Prettier format, examples gallery, friendly errors

## goal

Owner feedback: preview UI is unpleasant, no transitions on hover/click/state changes, themes are ugly, raw TypeError on render when server is down, no HTML indent button, no HTML/CSS syntax coloring, no examples. Rebuild the UX per PROJECT-POLICY §4: primary BRAND theme (navy/teal/cream/blue/red) PLUS separate pleasant light and dark themes (policy requires at least one light and one dark BESIDES brand); token-based design with smooth transitions, explicit loading/error states with human messages, keyboard/focus accessibility; editor with syntax highlighting overlay, Format button (Prettier standalone bundled), built-in examples gallery with i18n names + save-current-as-example.

## why

Owner explicitly requested: transitions everywhere, pleasant themes, fix render TypeError, HTML indent button, HTML/CSS coloring, examples. Current UI also violates §4 (only 2 brand-restricted themes; policy demands brand primary + light + dark). Connection-refused shows raw 'TypeError: Failed to fetch' instead of an actionable message.

## non-goals

- No external runtime CDN downloads (everything bundled by Bun.build)
- No WYSIWYG editing
- No change to the render/inspect/save API contract or core
- No new brand assets (canonical only)

## slices

- global_gate: none

### S1 — Editor tooling: syntax highlighter, Prettier format, examples module
- **Status**: done
- **Files**: `tools/scripts/preview/ui/highlight.ui.ts`, `tools/scripts/preview/ui/examples.ui.ts`, `tools/scripts/preview/ui/format.ui.ts`, `tools/scripts/preview/editor.spec.ts`, `package.json`
- **Gate**: none
- **Decisions**: prettier devDependency (standalone + html/css parsers) bundled by Bun.build — reuse a real formatter instead of hand-rolling indentation; highlighter is a small pure tokenizer (no deps) rendering escaped spans behind a transparent textarea
- acceptance:
  - "`bun test tools/scripts/preview/editor.spec.ts` exits 0: HTML/CSS tokenizer produces escaped highlighted markup (tags/attrs/strings/comments/selectors/properties/values/at-rules), formatter indents nested HTML and expands CSS one-declaration-per-line via bundled Prettier standalone, examples module ships >=5 bilingual named examples with valid html/css/size and roundtrips user examples through a storage adapter"
- shipped-in: `5adb5f7a14c3`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 5adb5f7a14c3, validate exit 0 and tests 11/11 claimed, no recorded run cited; acceptance 1/1: (1) reproduced in review worktree claude-opus-4.5-batch-all-g3: bun test editor.spec.ts exit 0, 11 pass 0 fail, 95 expect() calls — independently reproduced in review worktree

### S2 — UX rebuild: brand+light+dark token themes, transitions, states, friendly errors, wire editor tools
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/app.ui.ts`, `tools/scripts/preview/ui/i18n.ui.ts`, `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/ui/pdfview.ui.ts`, `tools/scripts/preview/preview.script.ts`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/package/build-package.script.ts`, `package.json`
- **Gate**: none
- **Decisions**: CSS custom-property tokens per [data-theme]; brand theme is default; light/dark use pleasant neutral surfaces (policy: light+dark besides brand); 150-220ms ease transitions on hover/focus/press/state; health dot + 10s poll; loading spinner on render; toast-style status with error code + human message; prefers-reduced-motion respected
- acceptance:
  - "`bun test tools/scripts/preview` exits 0: three themes (brand primary with all 5 palette hexes, light, dark) as token sets, transitions defined for interactive elements, i18n en/es parity incl. new editor/examples/error strings, connection failure maps to actionable i18n message (serverDown) not raw TypeError, examples selector + format button + highlight overlay wired in index.html; `bun run validate` exits 0; tsc strict clean"
- shipped-in: `5adb5f7a14c3`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 5adb5f7a14c3, validate exit 0 and tests 52/52 claimed, no recorded run cited; acceptance 1/1: (1) reproduced in review worktree claude-opus-4.5-batch-all-g3: bun test tools/scripts/preview/ exit 0, 52 pass 0 fail, 612 expect() calls across 4 files (design 1… — independently reproduced in review worktree

### S3 — Design system overhaul: tanit-style tokens with logo palette, custom animated dropdowns, themed scrollbars, real app logo, owner footer
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/dropdown.ui.ts`, `tools/scripts/preview/ui/footer.ui.ts`, `tools/scripts/preview/design.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/preview/design.spec.ts` exits 0: token-based themes (brand primary keeps all 5 policy hexes), custom dropdown + scrollbar + footer styles asserted, footer shows owner copyright and GitHub/npm/Docker/LinkedIn links, header uses the canonical app logo served in place"
- shipped-in: `5adb5f7a14c3`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 5adb5f7a14c3, validate exit 0 and tests 12/12 claimed, no recorded run cited; acceptance 1/1: (1) reproduced in review worktree claude-opus-4.5-batch-all-g3: bun test design.spec.ts exit 0, 12 pass 0 fail, 56 expect() calls (standalone run); also 12/12 with… — independently reproduced in review worktree; design.spec ships 12 tests (not the 15 anticipated in the handoff), all passing

### S4 — PDF reader experience: fullscreen viewer with zoom, open-in-real-viewer/download, multi-page/multi-label/mixed-size examples gallery
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `tools/scripts/preview/ui/pdfview.ui.ts`, `tools/scripts/preview/ui/examples.ui.ts`, `tools/scripts/preview/ui/app.ui.ts`, `tools/scripts/preview/ui/i18n.ui.ts`, `tools/scripts/preview/preview.script.ts`, `tools/scripts/preview/reader.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/preview/reader.spec.ts` exits 0: viewer supports fullscreen + zoom controls, PDF export/open route serves the rendered bytes inline, gallery ships >=8 examples including >=2 multi-page documents, multi-label sheet and mixed page sizes"
- shipped-in: `5adb5f7a14c3`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 5adb5f7a14c3, validate exit 0 and tests 13/13 claimed, no recorded run cited; acceptance 1/1: (1) reproduced in review worktree claude-opus-4.5-batch-all-g3 with fetched chrome-headless-shell engine 158.0.8127.107: bun test reader.spec.ts exit 0, 13 pass 0 … — independently reproduced in review worktree; reader.spec ships 13 tests (not the 14 anticipated in the handoff), all passing

## acceptance

- `bun test tools/scripts/preview/editor.spec.ts` exits 0: HTML/CSS tokenizer produces escaped highlighted markup (tags/attrs/strings/comments/selectors/properties/values/at-rules), formatter indents nested HTML and expands CSS one-declaration-per-line via bundled Prettier standalone, examples module ships >=5 bilingual named examples with valid html/css/size and roundtrips user examples through a storage adapter
- `bun test tools/scripts/preview` exits 0: three themes (brand primary with all 5 palette hexes, light, dark) as token sets, transitions defined for interactive elements, i18n en/es parity incl. new editor/examples/error strings, connection failure maps to actionable i18n message (serverDown) not raw TypeError, examples selector + format button + highlight overlay wired in index.html; `bun run validate` exits 0; tsc strict clean
- `bun test tools/scripts/preview/design.spec.ts` exits 0: token-based themes (brand primary keeps all 5 policy hexes), custom dropdown + scrollbar + footer styles asserted, footer shows owner copyright and GitHub/npm/Docker/LinkedIn links, header uses the canonical app logo served in place
- `bun test tools/scripts/preview/reader.spec.ts` exits 0: viewer supports fullscreen + zoom controls, PDF export/open route serves the rendered bytes inline, gallery ships >=8 examples including >=2 multi-page documents, multi-label sheet and mixed page sizes
