---
id: f-6771ecf6
title: "f-78dbb354 S2 follow-up: Verify composed editor overlays in the rendered Preview"
kind: feat
status: review
type: proposal
track: product
date: 2026-12-13
follows: f-78dbb354 S2
---

# f-6771ecf6 — f-78dbb354 S2 follow-up: Verify composed editor overlays in the rendered Preview

## goal

Meet the criteria mai-code-2-flash found unmet in f-78dbb354 S2:

- `bun test apps/preview/tests/design.spec.ts --bail` verifies the static app checks and rendered syntax overlays across supported workspace viewport sizes.: Ran once: the suite timed out after 300000 ms in `native HTML/CSS Preview publishes the visible PDF` at apps/preview/tests/design.spec.ts:194, before the named overlay assertions in `dataEditorCallbackHl` and viewport coverage completed.
- `bun run validate` passes.: Ran once and exited 1: validate reported FAILED (1) at the repository layout gate: `apps/docs: missing package.json; every app must declare @yampdf/<name>`. The live manifest is now present at apps/docs/package.json with name @yampdf/docs, but the acceptance run did not pass.

## why

The review of f-78dbb354 S2 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-78dbb354: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Verify composed editor overlays in the rendered Preview
- **Status**: review
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` verifies the static app checks and rendered syntax overlays across supported workspace viewport sizes. — proven by apps/preview/tests/design.spec.ts"
  - "`bun run validate` passes. — proven by apps/preview/tests/design.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @fdc4330
- criterion-evidence: 2 pass apps/preview/tests/design.spec.ts @fdc4330
- ledger: {"activeMs":347152,"agent":"gpt-6-luna","at":"2026-12-15T18:56:37.152Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-6771ecf6-S1/f-78dbb354-s2-follow-up-verify-composed-editor","wallMs":347152}
- shipped-in: `ad2adef3dbc6`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @fdc4330
- criterion-evidence: 2 pass apps/preview/tests/design.spec.ts @fdc4330

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` verifies the static app checks and rendered syntax overlays across supported workspace viewport sizes.
- `bun run validate` passes.
