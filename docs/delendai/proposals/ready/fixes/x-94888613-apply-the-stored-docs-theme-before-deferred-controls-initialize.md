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
- **Files**: `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `new:apps/docs/src/client/site-theme.ui.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/tests/site-build.spec.ts`, `libs/app-shell/preferences.service.ts`
- **Gate**: e2e
- **Decisions**: Apply the theme before paint from the existing typed preference service. Defer selectors and other controls independently. A deterministic test delays the regular controls, inspects the current document before those controls run, then verifies their selected value once they initialize. Preserve brand defaults and keyboard, language and reduced-motion behavior.
- acceptance:
  - "Run `bun test apps/docs/tests/site-shell.spec.ts --bail`. With the deferred controls intentionally delayed, a stored Forest preference is already applied to the new localized route; the selector agrees after hydration and existing keyboard, theme contrast, logo and layout assertions still pass."
  - "Run `bun test apps/docs/tests/site-build.spec.ts --bail`. The built Docs site serves a working startup asset under its configured base path and its regular controls."
  - "Run `bun run typecheck` and `bun run validate` before recording the new exact release certification."

## acceptance

- Run `bun test apps/docs/tests/site-shell.spec.ts --bail`. With the deferred controls intentionally delayed, a stored Forest preference is already applied to the new localized route; the selector agrees after hydration and existing keyboard, theme contrast, logo and layout assertions still pass.
- Run `bun test apps/docs/tests/site-build.spec.ts --bail`. The built Docs site serves a working startup asset under its configured base path and its regular controls.
- Run `bun run typecheck` and `bun run validate` before recording the new exact release certification.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T19:10:02.320Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-94888613-all-G2/work"}
