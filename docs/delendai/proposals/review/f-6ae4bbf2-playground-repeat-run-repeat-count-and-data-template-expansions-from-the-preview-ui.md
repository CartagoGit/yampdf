---
id: f-6ae4bbf2
title: "Playground repeat: run repeat{count} and data+template expansions from the preview UI"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T14:13:36.741Z
last-transition-id: a4c19466-ed95-4f9d-b4fd-b452877cd87c
last-correlation-id: a4c19466-ed95-4f9d-b4fd-b452877cd87c
last-transition-from: in-progress
last-transition-at: 2026-12-03T14:36:37.582Z
shipped-in:
  - "b58931dfcbf3"
---

# f-6ae4bbf2 — Playground repeat: run repeat{count} and data+template expansions from the preview UI

## goal

Expose the contract's repeat operation in the preview playground: an explicit Repeat panel (off / identical count / data+host-template) so the owner can paste code and data and see the repeated PDF, exactly as the API contract defines (callback runs host-side, never shipped to the engine).

## why

Owner: 'el playground iba a tener la opcion de poner codigo para ver como se veria repetido'. The core implements repeat (count via qpdf duplication without per-item browser work; data+callback host-side) and the bindings test it, but the preview UI only renders single documents — the planned playground capability was never surfaced.

## non-goals

- No new template language (the template is plain JS the user writes, executed in the browser host per 07-preview test-script rule)
- No remote execution: localhost only, trusted content
- No changes to the neutral contract

## slices

- global_gate: none

### S1 — Repeat panel in the preview UI + i18n + wiring through the existing render API
- **Status**: done
- **Files**: `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/app.ui.ts`, `tools/scripts/preview/ui/i18n.ui.ts`, `tools/scripts/preview/ui/style.css`, `new:tools/scripts/preview/repeat.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/preview/repeat.spec.ts` exits 0: repeat panel markup wired (mode selector, count input, data JSON + JS template editors), i18n en/es parity for new keys, count mode posts operation=repeat to /api/render, data+template expands host-side via new Function and posts renderBatch, template errors surface as CANCELLED-style friendly status, and a live-server test renders repeat count=3 to a 3-page PDF through the real core"
- shipped-in: `b58931dfcbf3`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at b58931dfcbf3, validate exit 0 and tests 57/57 claimed, no recorded run cited; acceptance 1/1: (1) reproduced: preview suite 57/57 incl live repeat count=3 -> x-yampdf-pages 3, repeat.spec 5/5, tsc 0, validate PASS — independently reproduced

## acceptance

- `bun test tools/scripts/preview/repeat.spec.ts` exits 0: repeat panel markup wired (mode selector, count input, data JSON + JS template editors), i18n en/es parity for new keys, count mode posts operation=repeat to /api/render, data+template expands host-side via new Function and posts renderBatch, template errors surface as CANCELLED-style friendly status, and a live-server test renders repeat count=3 to a 3-page PDF through the real core
