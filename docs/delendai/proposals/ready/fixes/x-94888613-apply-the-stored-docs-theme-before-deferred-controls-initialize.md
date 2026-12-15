---
id: x-94888613
title: "Apply the stored Docs theme before deferred controls initialize"
kind: fix
status: ready
type: proposal
track: docs
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T19:09:53.095Z
---

# x-94888613 — Apply the stored Docs theme before deferred controls initialize

## goal

Keep the selected visual theme visible continuously while navigating the statically generated Docs, downloads, benchmarks, and distribution pages.

## why

The release candidate Docs job 152816133257 on develop 89452dec8 reached /yampdf/downloads/ in English with the expected logo and layout, but observed the default Brand theme and selector before the saved Forest selection appeared. Local tests passed when the controls loaded quickly. Delaying deferred controls independently lets the browser prove what visitors see on the first render rather than depending on scheduler timing.

## non-goals

- Replace the shared theme palette, translation source, or static Docs build approach.
- Publish a deployment or change the release version to mask the failed hosted certification.

## slices

- global_gate: none

### S1 — Use the shared saved-theme source at Docs startup and verify delayed hydration
- **Status**: pending
- **Files**: `apps/docs/src/components/site-layout.component.tsx`, `new:apps/docs/src/client/site-theme-bootstrap.ui.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/tests/site-build.spec.ts`
- **Gate**: e2e
- **Decisions**: Compile the existing shared theme preference resolver into a small inline script, applied before CSS at the one static page writer. Keep controls deferred and assert their eventual hydration together with preservation of the first theme on locale and route changes.
- acceptance:
  - "Run `bun test apps/docs/tests/site-shell.spec.ts --bail`. When the deferred controls are intentionally delayed, the stored Forest preference is already applied to the new localized route; the selector agrees after hydration and the keyboard, theme contrast, logo and layout checks still pass."
  - "Run `bun test apps/docs/tests/site-build.spec.ts --bail`. The built document contains the shared theme bootstrap before any site CSS and retains the deferred controls under its configured base path."
  - "Run `bun run typecheck` and `bun run validate` before recording the new exact release certification."

## acceptance

- Run `bun test apps/docs/tests/site-shell.spec.ts --bail`. When the deferred controls are intentionally delayed, the stored Forest preference is already applied to the new localized route; the selector agrees after hydration and the keyboard, theme contrast, logo and layout checks still pass.
- Run `bun test apps/docs/tests/site-build.spec.ts --bail`. The built document contains the shared theme bootstrap before any site CSS and retains the deferred controls under its configured base path.
- Run `bun run typecheck` and `bun run validate` before recording the new exact release certification.
