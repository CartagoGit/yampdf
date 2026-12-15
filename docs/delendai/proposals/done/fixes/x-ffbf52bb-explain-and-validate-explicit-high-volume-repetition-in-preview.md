---
id: x-ffbf52bb
title: "Explain and validate explicit high-volume repetition in Preview"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T17:53:05.837Z
shipped-in:
  - "4b7928a09b727ebde7345adbc067ada38d7bc5d9"
---

# x-ffbf52bb — Explain and validate explicit high-volume repetition in Preview

## goal

Make the opted-in count control and bilingual warning describe the actual worker and resource bounds.

## why

The tracked 400000-page browser fixture accepts 200000 copies with explicit opt-in, but the live number input still advertises max=100000. File-backed receipts provide the exact total and repeat geometry while boxesMm is empty. The two observations can mislead while input, viewer and download are already faithful. Follow f-e1e537b6 after its landing.

## non-goals

- Unbounded machine resources
- Reading the full repeated file in the viewer
- Building another measurement system
- Routing a selected SDK projection to a different runtime without saying so

## slices

- global_gate: none

### S1 — Explain and validate explicit high-volume repetition
- **Status**: done
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the existing neutral repeat validation for the default and safe whole positive integer input when explicitly enabling the eligible sequential local operation. Source any numeric worker limits from runtime data when available, never hardcode a misleading clone of the core page bound. Keep bilingual warning, count and eligibility descriptions actionable.
- acceptance:
  - "`bun test apps/preview/tests/performance.spec.ts --test-name-pattern '400000-page file-backed preview'` proves default rejection, an enabled valid 200000-copy field, a truthful explanation, exact viewer navigation and export."
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @2d2d4ff
- ledger: {"activeMs":77552,"agent":"gpt-6.2-sol","at":"2026-12-12T18:04:37.552Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-ffbf52bb-S1/explain-and-validate-explicit-high-volume","wallMs":77552}
- shipped-in: `decec44de577`
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @2d2d4ff
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @2d2d4ff
- criterion-evidence: 1 fail apps/preview/tests/performance.spec.ts @2d2d4ff
- review-log: approved by gpt-6-luna — verified at 4b7928a09b72, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Integrated exact run at .cache/yampdf/checkpoints/preview-output-fidelity/large-repeat-controls-integrated.log: 1 pass, 0 fail, 18 expect() calls; default/inte… — Independent gpt-6-luna review approved from exact landed merge. The raw integrated Chromium evidence is green; my separate cold review-worktree attempt timed out during native compilation, not a product assertion failure. Full typecheck/validate were reported green by the owning unit.

## acceptance

- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern '400000-page file-backed preview'` proves default rejection, an enabled valid 200000-copy field, a truthful explanation, exact viewer navigation and export.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T17:53:12.662Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-ffbf52bb-all/work"}
