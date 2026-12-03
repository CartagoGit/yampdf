---
id: f-9012c611
title: "S9: preview inspector — local localhost tool, real PDF + measurements + explicit save, en/es + multi-theme brand UI"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T08:52:20.769Z
last-transition-id: c092101b-82b6-4786-94e0-8f59f2079a5f
last-correlation-id: c092101b-82b6-4786-94e0-8f59f2079a5f
last-transition-from: in-progress
last-transition-at: 2026-12-03T09:10:49.689Z
shipped-in:
  - "6834ef614c35"
---

# f-9012c611 — S9: preview inspector — local localhost tool, real PDF + measurements + explicit save, en/es + multi-theme brand UI

## goal

Roadmap S9 first slice: an explicitly-launched local preview inspector (no resident process by default, localhost-only) that renders HTML/CSS through the real core, shows the actual PDF, reports real measurements via the qpdf oracle, and saves explicitly. Every visual surface multi-language (en/es) and multi-theme with the brand palette per PROJECT-POLICY §4.

## why

Roadmap S9+: 'Preview inspector and editor... Real PDF, measurements, explicit file saving'. Product doc: preview optional and late — S0-S8 are done and released (v0.3.0), so the preview is now the next unblocked item. Owner gates (registry publication, native runners) stay untouched.

## non-goals

- No WYSIWYG editor (out of scope v1)
- No resident server by default — explicit launch only
- No remote network resources in preview (security policy)
- No registry publication

## slices

- global_gate: none

### S1 — Preview server: localhost-only API over the real core (render/inspect/save/health)
- **Status**: done
- **Files**: `new:tools/scripts/preview/preview.script.ts`, `new:tools/scripts/preview/preview.spec.ts`
- **Gate**: none
- **Decisions**: Bun.serve port configurable (default 4780), import.meta.main guard so tests import createPreviewServer; last rendered PDF kept in memory only (no business data persisted); save delegates to core/io/save
- acceptance:
  - "`bun test tools/scripts/preview` exits 0: server binds 127.0.0.1 only, POST /api/render returns real PDF bytes, /api/inspect reports qpdf measurements, /api/save refuses overwrite by default and writes explicitly, /api/health reports engine status, zero orphan engines after close"
- shipped-in: `6834ef614c35`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 6834ef614c35, validate exit 0 and tests 11/11 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g3: 11/11 pass 192 expects; LIVE API verified with curl: health engine 158.0.8127.107 available, render 200 application/pdf %PD… — localhost-only Bun.serve; PDF in memory only, explicit save via core/io/save; no business data persisted

### S2 — Inspector UI: en/es i18n + light/dark brand themes, PDF view + measurements + explicit save
- **Status**: done
- **Files**: `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/app.ui.ts`, `tools/scripts/preview/ui/i18n.ui.ts`, `tools/scripts/preview/ui/style.css`, `docs/planning/ROADMAP.md`
- **Gate**: none
- **Decisions**: UI logic in TS transpiled by Bun.build at serve time (tools convention); browser-facing bundle is generated, not a hand-written .js; localStorage persists lang/theme; iframe blob preview of the real PDF
- acceptance:
  - "`bun test tools/scripts/preview` exits 0 including UI checks: served bundle contains complete en+es dictionaries (no missing keys), CSS defines light+dark themes using ONLY brand palette #0A1E5E #3FE0D0 #F7F0E3 #2E6FD8 #E63946 (+neutral text), index.html wires lang/theme toggles; tsc strict clean"
- shipped-in: `6834ef614c35`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 6834ef614c35, validate exit 0 and tests 11/11 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g3: UI policy tests pass — every STRINGS key has non-empty en AND es, every data-i18n key in index.html exists in dictionaries … — language-switch re-renders measurements table (fix verified); localStorage persists lang/theme; ROADMAP S9 row updated

## acceptance

- `bun test tools/scripts/preview` exits 0: server binds 127.0.0.1 only, POST /api/render returns real PDF bytes, /api/inspect reports qpdf measurements, /api/save refuses overwrite by default and writes explicitly, /api/health reports engine status, zero orphan engines after close
- `bun test tools/scripts/preview` exits 0 including UI checks: served bundle contains complete en+es dictionaries (no missing keys), CSS defines light+dark themes using ONLY brand palette #0A1E5E #3FE0D0 #F7F0E3 #2E6FD8 #E63946 (+neutral text), index.html wires lang/theme toggles; tsc strict clean
