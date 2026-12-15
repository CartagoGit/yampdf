---
id: x-42202146
title: "Restore deterministic Preview startup with shared first paint"
kind: fix
status: in-progress
type: proposal
track: general
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T01:38:19.107Z
---

# x-42202146 — Restore deterministic Preview startup with shared first paint

## goal

Restore the previously certified Preview controller entrypoint while retaining the shared server-rendered brand shell.

## why

The additional animation-frame and dynamic import before starting the controller allow the completed page to accept interactions too early. The hosted Preview certification shows missing control bindings and draft-only template output after the change.

## non-goals

- Restore duplicate branding markup, eagerly load optional editor tools, or relax release certification.

## slices

- global_gate: none

### S1 — Restore normal controller module startup
- **Status**: pending
- **Files**: `apps/preview/src/client/app.ui.tsx`, `apps/preview/tests/editor.spec.ts`, `CHANGELOG.md`, `apps/preview/CHANGELOG.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run apps/preview/tests/preview.spec.ts for canonical bundle routes."
  - "Run apps/preview/tests/browser.spec.ts for restored controller-driven publications."
  - "Run apps/preview/tests/performance.spec.ts for integrated viewport and final PDF publication."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice and compare the generated 0.28.0 and Preview entries."

## acceptance

- Run apps/preview/tests/preview.spec.ts for canonical bundle routes.
- Run apps/preview/tests/browser.spec.ts for restored controller-driven publications.
- Run apps/preview/tests/performance.spec.ts for integrated viewport and final PDF publication.
- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice and compare the generated 0.28.0 and Preview entries.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T01:38:27.799Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-42202146-all-G2/work"}
