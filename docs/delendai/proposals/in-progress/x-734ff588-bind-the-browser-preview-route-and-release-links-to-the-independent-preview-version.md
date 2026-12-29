---
id: x-734ff588
title: "Bind the browser Preview route and release links to the independent Preview version"
kind: fix
status: in-progress
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:36:30.410Z
---

# x-734ff588 — Bind the browser Preview route and release links to the independent Preview version

## goal

Publish a versioned Preview browser surface when the Preview component changes and reject stale deployed app versions.

## why

The playground historically inherited Docs identity even when the local Preview changed. Its browser edition must report Preview ownership.

## non-goals

- No claims of native HTML rendering in a static browser or separate registry.

## slices

- global_gate: none

### S1 — Match every app version in the artifact against the certified ledger
- **Status**: pending
- **Files**: `apps/docs/src/data/app-versions.service.ts`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/tests/app-versions.spec.ts`, `.github/workflows/pages.yml`
- **Gate**: type
- **Decisions**: Use the Preview component for the browser playground, retaining a historical fallback for early source checkouts. Localize the route and validate the deployed version per app before upload.
- acceptance:
  - "Run `bun test apps/docs/tests/app-versions.spec.ts` with a distinct Preview version and historical manifests."

## acceptance

- Run `bun test apps/docs/tests/app-versions.spec.ts` with a distinct Preview version and historical manifests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-29T22:36:41.425Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-734ff588-all/browser-preview-version"}
