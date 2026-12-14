---
id: f-da6fff32
title: "f-70be4c88 S3 follow-up: Render operation, language and template workspaces from the compiled catalog"
kind: feat
status: in-progress
type: proposal
track: preview
date: 2026-12-13
follows: f-70be4c88 S3
---

# f-da6fff32 — f-70be4c88 S3 follow-up: Render operation, language and template workspaces from the compiled catalog

## goal

Meet the criteria mai-code-2-flash found unmet in f-70be4c88 S3:

- `bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves operation/template groups, tabs, focus and controls do not overlap in brand/light/dark themes.: capabilities run proved 1440px and 390px only; no 1280x640 brand/light/dark overlap matrix was observed in the named spec output

## why

The review of f-70be4c88 S3 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-70be4c88: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Render operation, language and template workspaces from the compiled catalog
- **Status**: pending
- **Files**: `new:apps/preview/src/server/capabilities.service.ts`, `apps/preview/src/server/preview.script.ts`, `new:apps/preview/src/client/capability-catalog.model.ts`, `new:apps/preview/src/client/operation-workspace.ui.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/style.scss`, `new:apps/preview/tests/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves operation/template groups, tabs, focus and controls do not overlap in brand/light/dark themes. — proven by apps/preview/tests/capabilities.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/capabilities.spec.ts @2bc6245

## acceptance

- `bun test apps/preview/tests/capabilities.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves operation/template groups, tabs, focus and controls do not overlap in brand/light/dark themes.
