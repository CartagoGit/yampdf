---
id: x-734ff588
title: "Bind the browser Preview route and release links to the independent Preview version"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:36:30.410Z
shipped-in:
  - "d890d8a88207f640a43f2984c06ea25a44299833"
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
- **Status**: done
- **Files**: `apps/docs/src/data/app-versions.service.ts`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/tests/app-versions.spec.ts`, `.github/workflows/pages.yml`
- **Gate**: type
- **Decisions**: Use the Preview component for the browser playground, retaining a historical fallback for early source checkouts. Localize the route and validate the deployed version per app before upload.
- acceptance:
  - "Run `bun test apps/docs/tests/app-versions.spec.ts` with a distinct Preview version and historical manifests."
- shipped-in: `f8371fc6a68f`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at d890d8a88207, validate exit 0 and tests 19/19 claimed, no recorded run cited; acceptance 1/1: (1) Preview app-version tests passed 5 of 5, including distinct 0.12.3 Preview, historical fallback, invalid versions and 68 locale static routes. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer15-pass.log + peer15-workflows.log plus verified local gates on 9b888aeb9

## acceptance

- Run `bun test apps/docs/tests/app-versions.spec.ts` with a distinct Preview version and historical manifests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1013000,"agent":"gpt-6.3-astra","at":"2026-12-29T22:36:41.425Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-734ff588-all/browser-preview-version","wallMs":1013000}
