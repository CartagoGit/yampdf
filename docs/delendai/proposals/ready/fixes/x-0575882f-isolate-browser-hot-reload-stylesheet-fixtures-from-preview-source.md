---
id: x-0575882f
title: "Isolate browser hot-reload stylesheet fixtures from Preview source"
kind: fix
status: ready
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T21:47:29.261Z
---

# x-0575882f — Isolate browser hot-reload stylesheet fixtures from Preview source

## goal

Keep browser hot-reload tests watching real compiled Preview CSS while confining test stylesheet edits to each server's disposable fixture.

## why

The acceptance run at 8f64fdaef showed a real tracked style.scss diff while a browser test waited for the generated --preview-test-stylesheet-revision. The normal finally block restored the file, but parallel readers can still observe fake CSS, and an interrupted runner can leave that change in the checkout. The server already supports an injected clientSourceRoot and builds/watches the CSS files it actually loads.

## non-goals

- Do not alter product styling, public routes, actual hot-reload signals, or the default server client source.
- Do not skip real browser and file-watcher assertions or introduce a second hot-reload mechanism.

## slices

- global_gate: none

### S1 — Use a private stylesheet fixture for each reload scenario
- **Status**: pending
- **Files**: `apps/preview/tests/preview-stylesheet.fixture.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Prefer the existing clientSourceRoot option: create disposable fixture under the ignored workspace cache, reuse the real app JS entry via an import shim and snapshot only the relative Sass source set. Keep both test reads and the real file watch isolated per server; retain fixture until the owned server closes, then remove it even after startup or assertion failures. Preserve the selected SDK manifest, navigation and publication assertions. Do not edit the tracked stylesheet in any of these tests.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail --test-name-pattern 'hot reload restores image quality|hot reload restores current finals|remains nonblank through tabs'` proves CSS-change reloads still preserve editor and PDF state while the original tracked stylesheet is byte-identical."
  - "`bun test apps/preview/tests/design.spec.ts --bail --test-name-pattern 'owned page reload and stylesheet reload'` proves the private stylesheet is actually applied at both viewport sizes and checks the original tracked stylesheet remains unchanged."
  - "`bun run validate` and `bun run typecheck` pass."

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail --test-name-pattern 'hot reload restores image quality|hot reload restores current finals|remains nonblank through tabs'` proves CSS-change reloads still preserve editor and PDF state while the original tracked stylesheet is byte-identical.
- `bun test apps/preview/tests/design.spec.ts --bail --test-name-pattern 'owned page reload and stylesheet reload'` proves the private stylesheet is actually applied at both viewport sizes and checks the original tracked stylesheet remains unchanged.
- `bun run validate` and `bun run typecheck` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T21:47:35.162Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-0575882f-all-G2/preview-stylesheet-fixture-isolation"}
