---
id: r-f7a01693
title: "Use the canonical YamPdf logo, banner and favicon in every app"
kind: refactor
status: done
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T00:46:28.625Z
shipped-in:
  - "2c1366c974d5"
---

# r-f7a01693 — Use the canonical YamPdf logo, banner and favicon in every app

## goal

Serve the three canonical assets from a common catalog, use the logo in every shared identity, make the banner available from the identity on every screen, and feature it on the dashboard.

## why

The shared header presently uses the favicon as its logo and the site builder publishes only that asset. The owner wants every application to use the real banner, logo and favicon already stored in assets/branding.

## non-goals

- Keep the tracked artwork byte-identical and preserve support for the existing Preview favicon URL. Do not fetch a full-width banner eagerly in the editor or consume space in the PDF workbench.

## slices

- global_gate: none

### S1 — Wire all shared application chrome to the canonical artwork
- **Status**: done
- **Files**: `new:libs/app-shell/brand-assets.constant.ts`, `libs/app-shell/app-header.component.tsx`, `libs/app-shell/preferences.service.ts`, `libs/app-shell/_chrome.scss`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/styles/base.scss`, `apps/preview/src/client/components/app-shell.component.tsx`, `apps/preview/src/server/preview.script.ts`, `apps/docs/tests/site-build.spec.ts`, `apps/docs/tests/site-shell.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the supplied logo in a keyboard-operable banner disclosure within the shared identity, preserve the textual Home link, and reuse the responsive Banner component in the dashboard. The favicon stays a browser icon. Publish only the canonical byte-identical assets at allowlisted paths, retain the legacy local favicon route, and verify both root and Pages paths.
- acceptance:
  - "`bun test --bail apps/docs/tests/site-build.spec.ts apps/docs/tests/site-shell.spec.ts` verifies original branding assets, responsive placement and keyboard disclosure in EN and ES."
  - "`bun test apps/preview/tests/design.spec.ts` verifies the Preview identity, app shell geometry and canonical asset routes."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `2c1366c974d5`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 2c1366c974d5, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 3/3: (1) Ran exact pair in G98 after provisioning native binaries and pinned browser:6 pass,0 fail,155 expect() calls across2 files,6.42s. Built24 static routes with ba… (2) Ran design.spec in G98:24 pass,0 fail,813 expect() calls,287.95s. 1280px and390px shell geometry and canonical asset route patterns passed. (3) bun run typecheck exit0 and bun run validate PASS exit0 in G98 at candidate2c1366c974d5. — Candidate2c1366c974d5 verified ancestor of G98 HEAD. Gate e2e satisfied; Docs6/6 and Preview design24/24, both with native/pinned-browser fallback in G98.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/create/gpt-6-luna/r-f7a01693-all-G2/canonical-shell-brand-assets on develop (refs/heads/wip/create/gpt-6-luna/r-f7a01693-all-G2/canonical-shell-brand-assets) (2c1366c974d543f2acf0eebefdd262a535f304a9), opened by mai-code-2-flash

## acceptance

- `bun test --bail apps/docs/tests/site-build.spec.ts apps/docs/tests/site-shell.spec.ts` verifies original branding assets, responsive placement and keyboard disclosure in EN and ES.
- `bun test apps/preview/tests/design.spec.ts` verifies the Preview identity, app shell geometry and canonical asset routes.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":433000,"agent":"gpt-6-luna","at":"2026-12-15T00:46:34.357Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/r-f7a01693-all-G2/canonical-shell-brand-assets","wallMs":433000}
