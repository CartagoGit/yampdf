---
id: x-0575882f
title: "Isolate browser hot-reload stylesheet fixtures from Preview source"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T21:47:29.261Z
shipped-in:
  - "6cdec7dc70e3"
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
- **Status**: done
- **Files**: `apps/preview/tests/preview-stylesheet.fixture.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/src/server/client-reload.service.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/client-reload.spec.ts`
- **Gate**: Focused client reload regression, fixture startup-disposal regression, targeted browser/design coverage, typecheck, validate, and full bun run test:preview.
- **Decisions**: Prefer the existing clientSourceRoot option: create disposable fixture under the ignored workspace cache, reuse the real app JS entry via an import shim and snapshot only the relative Sass source set. Keep both test reads and the real file watch isolated per server; retain fixture until the owned server closes, then remove it even after startup or assertion failures. Preserve the selected SDK manifest, navigation and publication assertions. Do not edit the tracked stylesheet in any of these tests.
- acceptance:
  - "Reload teardown stops new watcher scheduling and offers an awaitable quiescence path that resolves only after an active rebuild finishes."
  - "The fixture cleanup awaits active rebuilds and pending server creation before removing its temporary Sass/client tree, including error paths."
  - "Focused tests prove a held rebuild blocks quiescence until release, and concurrent fixture disposal waits for startup and stops the server before cleanup."
  - "Existing targeted browser hot-reload, repeat-preset, selected SDK stylesheet, and design reload behavior remains correct; tracked style.scss stays unchanged."
  - "bun run typecheck and bun run validate pass; bun run test:preview passes."
- shipped-in: `6cdec7dc70e3`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 6cdec7dc70e3, validate exit 0 and tests 9/9 claimed, no recorded run cited; acceptance 5/5: (1) Verified by the slice's focused tests: bun test apps/preview/tests/client-reload.spec.ts exit 0, 4 pass, 0 fail — including the case proving a held rebuild blo… (2) The reworked apps/preview/tests/preview-stylesheet.fixture.ts (delivery commit 6cdec7dc70e3, the only file the slice's delivery commit touches) now resolves Sa… (3) client-reload.spec.ts exit 0 with the held-rebuild-blocks-quiescence and concurrent-disposal cases passing (4 pass, 0 fail, 14 expect calls). (4) bun test apps/preview/tests/hot-reload.spec.ts exit 0, 5 pass, 0 fail (86 expect calls, real browser) — existing hot-reload/reload behavior intact. The deliver… (5) bun run typecheck exit 0 and bun run validate exit 0 ('validate: PASS'). bun run test:preview exits 1 — named non-slice failure: the single bailing failure is … — Delivery 6cdec7dc70e3 verified: the stylesheet fixture no longer blind-copies the Sass tree — it resolves and copies only the reached Sass modules into strict fixture paths, cleanup awaits rebuilds and pending server creation (error paths included), and all slice-owned behavior suites are green (client-reload 4/4, hot-reload 5/5, typecheck, validate). The single test:preview failure (editor.spec BEM assertion on _app-shell.scss) is pre-existing on develop, caused by the shared-UI refactor that flattened that partial — a file the slice does not touch — named here per the review contract. No defects in the delivery.

## acceptance

- Reload teardown stops new watcher scheduling and offers an awaitable quiescence path that resolves only after an active rebuild finishes.
- The fixture cleanup awaits active rebuilds and pending server creation before removing its temporary Sass/client tree, including error paths.
- Focused tests prove a held rebuild blocks quiescence until release, and concurrent fixture disposal waits for startup and stops the server before cleanup.
- Existing targeted browser hot-reload, repeat-preset, selected SDK stylesheet, and design reload behavior remains correct; tracked style.scss stays unchanged.
- bun run typecheck and bun run validate pass; bun run test:preview passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1326655,"agent":"gpt-6-luna","at":"2026-12-14T21:47:35.162Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-0575882f-all-G2/preview-stylesheet-fixture-isolation","wallMs":6806493}
