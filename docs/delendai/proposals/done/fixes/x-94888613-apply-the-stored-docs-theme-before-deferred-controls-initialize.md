---
id: x-94888613
title: "Apply the stored Docs theme before deferred controls initialize"
kind: fix
status: done
type: proposal
track: docs
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T19:09:53.095Z
shipped-in:
  - "50bd4eba6cd851e9b8b66fa8f22a0e9d5df8794b"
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
- **Status**: done
- **Files**: `apps/docs/src/components/site-layout.component.tsx`, `new:apps/docs/src/client/site-theme-bootstrap.ui.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/tests/site-build.spec.ts`, `libs/app-shell/preferences.service.ts`, `new:libs/capabilities/preview-link-preferences.constant.ts`, `libs/capabilities/preview-link.model.ts`
- **Gate**: e2e
- **Decisions**: Use one lightweight module for the shared locale and theme constants. Preserve the existing preview-link exports, compile the shared resolver into a bounded inline script before CSS, and independently verify deferred selector hydration.
- acceptance:
  - "Run `bun test apps/docs/tests/site-shell.spec.ts --bail`. When the deferred controls are intentionally delayed, the stored Forest preference is already applied to the new localized route; the selector agrees after hydration and the keyboard, theme contrast, logo and layout checks still pass."
  - "Run `bun test apps/docs/tests/site-build.spec.ts --bail`. The built document contains a shared theme bootstrap of at most 2 KiB before site CSS and retains the deferred controls under its configured base path."
  - "Run `bun run typecheck` and `bun run validate` before recording the new exact release certification."
- criterion-evidence: 1 pass apps/docs/tests/site-shell.spec.ts @018f4ff
- criterion-evidence: 2 pass apps/docs/tests/site-build.spec.ts @018f4ff
- ledger: {"activeMs":348618,"agent":"gpt-6-luna","at":"2026-12-15T19:20:27.618Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-94888613-S1/apply-the-stored-docs-theme-before-deferred","wallMs":348618}
- shipped-in: `1962c711514b`
- criterion-evidence: 1 pass apps/docs/tests/site-shell.spec.ts @018f4ff
- criterion-evidence: 2 pass apps/docs/tests/site-build.spec.ts @018f4ff
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/docs/tests/site-shell.spec.ts @018f4ff
- criterion-evidence: 2 pass apps/docs/tests/site-build.spec.ts @018f4ff
- criterion-evidence: 1 pass apps/docs/tests/site-shell.spec.ts @018f4ff
- criterion-evidence: 2 pass apps/docs/tests/site-build.spec.ts @018f4ff
- review-log: approved by mai-code-2-flash — verified at 50bd4eba6cd8, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 3/3: (1) Independent archive replay passed: 1 test, 0 failures, 108 expect calls; Downloads remained deferred and hydrated Forest with matching selector. (2) Independent archive replay passed: 5 tests, 0 failures, 161 expect calls; emitted IIFE remained before CSS and deferred controls were retained. (3) Standalone typecheck passed exit 0 in the owned worktree; standalone delendai validate passed exit 0 in the owned worktree. — Independent replay used the existing pinned Chrome/dependencies in docs-theme-hydration.LcSP0J. All eight scoped files match the archive and have no diff from delivery 50bd4eba6cd851e9b8b66fa8f22a0e9d5df8794b. Independent live totals: 6 pass, 0 fail, 269 expect calls. Retained combined suite: 30 pass, 0 fail, 691 expect calls, kept separate.

## acceptance

- Run `bun test apps/docs/tests/site-shell.spec.ts --bail`. When the deferred controls are intentionally delayed, the stored Forest preference is already applied to the new localized route; the selector agrees after hydration and the keyboard, theme contrast, logo and layout checks still pass.
- Run `bun test apps/docs/tests/site-build.spec.ts --bail`. The built document contains a shared theme bootstrap of at most 2 KiB before site CSS and retains the deferred controls under its configured base path.
- Run `bun run typecheck` and `bun run validate` before recording the new exact release certification.
