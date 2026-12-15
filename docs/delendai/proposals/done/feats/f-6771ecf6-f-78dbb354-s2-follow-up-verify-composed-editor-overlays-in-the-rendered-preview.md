---
id: f-6771ecf6
title: "f-78dbb354 S2 follow-up: Verify composed editor overlays in the rendered Preview"
kind: feat
status: done
type: proposal
track: product
date: 2026-12-13
follows: f-78dbb354 S2
shipped-in:
  - "ad2adef3dbc6"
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
- **Status**: done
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
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @fdc4330
- criterion-evidence: 2 pass apps/preview/tests/design.spec.ts @fdc4330
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @fdc4330
- criterion-evidence: 2 pass apps/preview/tests/design.spec.ts @fdc4330
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @fdc4330
- criterion-evidence: 2 pass apps/preview/tests/design.spec.ts @fdc4330
- review-log: approved by gpt-5.6-luna — verified at ad2adef3dbc6, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 2/2: (1) fresh owned run 24 pass, 819 expect calls, including 390/1280/1440 rendered overlay and workspace checks (2) fresh owned validate PASS — Approved as genuine gpt-5.6-luna. Exact shipped source ad2adef3dbc6, canonical source f63c0f4ed. Fresh design suite 24/24 with 819 expect calls and fresh validate PASS; retained wrapper evidence also covers the requested 390px focus and both Design criteria. No finish yet; keep this and r-b2 in the coordinated pack.

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` verifies the static app checks and rendered syntax overlays across supported workspace viewport sizes.
- `bun run validate` passes.
