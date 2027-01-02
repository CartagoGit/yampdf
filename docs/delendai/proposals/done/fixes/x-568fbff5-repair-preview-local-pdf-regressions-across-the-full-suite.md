---
id: x-568fbff5
title: "Repair Preview local PDF regressions across the full suite"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T14:47:06.682Z
shipped-in:
  - "59ed141c2750"
---

# x-568fbff5 — Repair Preview local PDF regressions across the full suite

## goal

Restore the full Preview test suite after local PDF reader wiring, while preserving local open and generated-final return behavior.

## why

CI for 417eb72ee reports three Preview failures: the thin app entrypoint assertion at editor.spec.ts:49, the 1280px workbench alignment assertion at design.spec.ts:2642, and viewer-window.spec.ts:81 because its custom viewer fixture omits the newly required #viewerSource node.

## non-goals

- Change local PDF validation, reader publication, or generated-final return semantics.
- Change Preview test timeouts or weaken existing design assertions.
- Publish or deploy any artifacts.

## slices

- global_gate: none

### S1 — Keep local PDF wiring thin, compact, and covered by Preview fixtures
- **Status**: done
- **Files**: `apps/preview/src/client/app.ui.tsx`, `new:apps/preview/src/client/local-pdf-open.ui.ts`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/viewer-window.spec.ts`
- **Gate**: e2e
- **Decisions**: 
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts apps/preview/tests/viewer-window.spec.ts --bail` passes while retaining an explicit thin-entrypoint assertion and mounting the full viewer DOM contract in the geometry fixture."
  - "`bun test apps/preview/tests/design.spec.ts --bail` passes, including aligned workbench headers at 1280px with the local PDF action visible."
  - "`bun run --cwd apps/preview test` passes the complete Preview suite, including the existing local-open, no-write, and generated-final return regression assertions."
  - "`bun x tsc --noEmit` exits 0 and `bun run validate` passes."
- shipped-in: `59ed141c2750`
- ledger: {"activeMs":63103,"agent":"gpt-6-luna","at":"2026-12-27T15:18:02.103Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-568fbff5-S1/repair-preview-local-pdf-regressions-across-the","wallMs":1563103}
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-6.2-sol
- review-log: approved by gpt-6.2-sol — verified at 59ed141c2750, validate exit 0 and tests 44/44 claimed, no recorded run cited; acceptance 4/4: (1) 40 editor and viewer-window specs passed in the review unit with the thin bootstrap assertion and full 400,000-page viewport geometry fixture. (2) Fresh pinned-browser 1280px and 1440px design checks passed after the later toolbar correction. Inspected the local PDF action retained in the reader, and veri… (3) The unchanged Preview surface on certified commit 48320f3a passed its complete hosted suite, 472 pass, 10 skips, zero failures in job 161583720429. The local b… (4) Typecheck and bun run validate passed in the review worktree. — The original delivered merge 62541444f did not pass the full hosted suite: runs 52129042822 and 52129038545 failed 1280px alignment. The later x-50cf5f07 toolbar and x-a0012317 export restoration changes are included in current proof. No historical failure is counted as a pass.

## acceptance

- `bun test apps/preview/tests/editor.spec.ts apps/preview/tests/viewer-window.spec.ts --bail` passes while retaining an explicit thin-entrypoint assertion and mounting the full viewer DOM contract in the geometry fixture.
- `bun test apps/preview/tests/design.spec.ts --bail` passes, including aligned workbench headers at 1280px with the local PDF action visible.
- `bun run --cwd apps/preview test` passes the complete Preview suite, including the existing local-open, no-write, and generated-final return regression assertions.
- `bun x tsc --noEmit` exits 0 and `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-27T14:47:12.278Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-568fbff5-all-G2/work"}
