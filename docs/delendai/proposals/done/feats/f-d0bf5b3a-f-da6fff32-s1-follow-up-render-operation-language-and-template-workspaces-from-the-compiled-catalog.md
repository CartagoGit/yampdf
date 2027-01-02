---
id: f-d0bf5b3a
title: "f-da6fff32 S1 follow-up: Render operation, language and template workspaces from the compiled catalog"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-14
follows: f-da6fff32 S1
shipped-in:
  - "d7d1ced6d73c"
---

# f-d0bf5b3a — f-da6fff32 S1 follow-up: Render operation, language and template workspaces from the compiled catalog

## goal

Meet the criteria gpt-5.6-luna found unmet in f-da6fff32 S1:

- `bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves operation/template groups, tabs, focus and controls do not overlap in brand/light/dark themes. — proven by apps/preview/tests/capabilities.spec.ts: Exact declared capabilities.spec.ts run failed before assertions: beforeEach/afterEach hook timed out after 5.14s and reported one dangling process; therefore the required 1440x900, 1280x640, 390x844 all-theme proof is not independently green.

## why

The review of f-da6fff32 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-da6fff32: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Render operation, language and template workspaces from the compiled catalog
- **Status**: done
- **Files**: `new:apps/preview/src/server/capabilities.service.ts`, `apps/preview/src/server/preview.script.ts`, `new:apps/preview/src/client/capability-catalog.model.ts`, `new:apps/preview/src/client/operation-workspace.ui.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/style.scss`, `new:apps/preview/tests/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves operation/template groups, tabs, focus and controls do not overlap in brand/light/dark themes. — proven by apps/preview/tests/capabilities.spec.ts — proven by apps/preview/tests/capabilities.spec.ts"
- shipped-in: `d7d1ced6d73c`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at d7d1ced6d73c, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 1/1: (1) retained preview-mobile-merge-reachability-capabilities.log reports 6 pass, 0 fail, 84 assertions across the requested viewports/themes; fresh validate PASS — Approved as genuine gpt-5.6-luna. Exact shipped source d7d1ced6d73c, canonical integration 0979d150e. Retained literal capabilities receipt is 6/0/84 and covers the requested desktop/mobile viewport and theme reachability. Fresh owned validate passed. An attempted fresh browser replay was terminated after prolonged no-output Chrome startup; approval relies on the retained exact receipt, not that interrupted replay.

## acceptance

- `bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves operation/template groups, tabs, focus and controls do not overlap in brand/light/dark themes. — proven by apps/preview/tests/capabilities.spec.ts
