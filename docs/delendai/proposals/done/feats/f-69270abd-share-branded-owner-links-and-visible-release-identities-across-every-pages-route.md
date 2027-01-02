---
id: f-69270abd
title: "Share branded owner links and visible release identities across every Pages route"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:28:29.248Z
shipped-in:
  - "127ead46126800e60067f7057cd743f9980d0b7d"
---

# f-69270abd — Share branded owner links and visible release identities across every Pages route

## goal

Show the current application and project versions and the Preview profile links on all public pages.

## why

Users cannot tell which site build they are reading and the public footer lacks the owner profiles.

## non-goals

- No external profile requests on page load or fabricated Preview version.

## slices

- global_gate: none

### S1 — Reuse owner links and icon styles and derive current application from the build manifest
- **Status**: done
- **Files**: `new:libs/app-shell/owner-profiles.ui.ts`, `libs/app-shell/_chrome.scss`, `libs/app-shell/brand-assets.constant.ts`, `apps/preview/src/client/footer.ui.ts`, `apps/preview/src/client/icons.ui.ts`, `apps/preview/src/client/styles/components/_footer.scss`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/app-versions.spec.ts`
- **Gate**: type
- **Decisions**: Share static links and icon markup with the local Preview. Render the owning app version and separate project version for every locale and detail route.
- acceptance:
  - "Run `bun test apps/docs/tests/app-versions.spec.ts` and check visible versions and owner links in every locale."
- shipped-in: `cf6d2e67f64f`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 127ead461268, validate exit 0 and tests 65/65 claimed, no recorded run cited; acceptance 1/1: (1) Built-route test and live Chromium proof show app/project versions and owner links in every locale — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer11-docs.log and peer12-browser.log verified mounted public Preview, SDK and shared version manifest in all four locales

## acceptance

- Run `bun test apps/docs/tests/app-versions.spec.ts` and check visible versions and owner links in every locale.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":603498,"agent":"gpt-6.3-astra","at":"2026-12-29T22:28:42.606Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-69270abd-all/shared-version-footer","wallMs":603498}
