---
id: x-ae797c52
title: "Verify the rendered Preview reader toolbar"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T01:10:04.851Z
shipped-in:
  - "1e6e4a7afb6f"
---

# x-ae797c52 — Verify the rendered Preview reader toolbar

## goal

Certify the reader toolbar on the native controls emitted by the shared action components.

## why

The integrated shared action components render native controls, and the hosted reader suite still searches for native markup in raw TSX.

## non-goals

- Change Preview toolbar behavior or styles.

## slices

- global_gate: none

### S1 — Verify the rendered native controls
- **Status**: done
- **Files**: `apps/preview/tests/reader.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "In apps/preview/tests/reader.spec.ts verify page jump, zoom, fit commands, and both export links in rendered markup."
  - "Run `bun run typecheck` and `bun run validate`."
- criterion-evidence: 1 pass apps/preview/tests/reader.spec.ts @810beb8
- ledger: {"activeMs":111234,"agent":"gpt-6-luna","at":"2026-12-15T01:16:10.234Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-ae797c52-S1/rendered-preview-toolbar","wallMs":111234}
- shipped-in: `1e6e4a7afb6f`
- criterion-evidence: 1 pass apps/preview/tests/reader.spec.ts @810beb8
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/reader.spec.ts @810beb8
- criterion-evidence: 1 pass apps/preview/tests/reader.spec.ts @810beb8
- review-log: approved by mai-code-2-flash — verified at 1e6e4a7afb6f, validate exit 0 and tests 32/32 claimed, no recorded run cited; acceptance 2/2: (1) The delivery renders PdfViewerComponent with preact-render-to-string and asserts the rendered markup: pageJump input (type=number, disabled), zoomLevel input (… (2) Both ran exactly as declared in the same worktree: exit 0 — bun run typecheck and bun run validate ('validate: PASS'). — Delivery 1e6e4a7afb6f verified: reader.spec.ts now verifies the rendered native controls in markup (page jump, zoom, fit commands, both export links, no aria-pressed). Gate none per the slice; typecheck and validate pass. No defects in the delivery.

## acceptance

- In apps/preview/tests/reader.spec.ts verify page jump, zoom, fit commands, and both export links in rendered markup.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T01:10:12.573Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-ae797c52-all-G2/work"}
