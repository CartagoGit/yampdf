---
id: x-4c82e9c6
title: "Revalidate generated Preview assets on reload"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T20:55:22.149Z
---

# x-4c82e9c6 — Revalidate generated Preview assets on reload

## goal

Avoid transferring the unchanged Preview bundle and stylesheet on every reload while keeping development changes visible immediately.

## why

Two local GETs consistently returned the same content hashes and full bodies with no validator. The app module measured 3838054 bytes and the stylesheet 91904 bytes. The completed client asset object already owns the exact delivered bytes.

## non-goals

- Keep the rendering and dynamic API cache behavior, the existing client routes and hot-reload notifications unchanged.

## slices

- global_gate: none

### S1 — Attach exact content tags to the built JavaScript and stylesheet
- **Status**: pending
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/hot-reload.spec.ts`
- **Gate**: e2e
- **Decisions**: Calculate content validators once when assembling the current client asset object. Use revalidation for the existing static JavaScript and stylesheet only. GET and HEAD with equal validators return empty 304 responses. Changed content has a new validator and returns the new bytes. Keep the existing reload event and dynamic PDF/JSON behavior.
- acceptance:
  - "`bun test apps/preview/tests/hot-reload.spec.ts --bail` verifies bodyless 304 responses for unchanged assets and a new 200 stylesheet after a real source change while hot reload still fires."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/hot-reload.spec.ts @0c2245d
- ledger: {"activeMs":45131,"agent":"gpt-6.2-sol","at":"2026-12-11T21:21:28.131Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-4c82e9c6-S1/revalidate-unchanged-preview-client-assets","wallMs":45131}
- shipped-in: `292ef86e5a9e`

## acceptance

- `bun test apps/preview/tests/hot-reload.spec.ts --bail` verifies bodyless 304 responses for unchanged assets and a new 200 stylesheet after a real source change while hot reload still fires.
- `bun run typecheck` and `bun run validate` exit 0.
