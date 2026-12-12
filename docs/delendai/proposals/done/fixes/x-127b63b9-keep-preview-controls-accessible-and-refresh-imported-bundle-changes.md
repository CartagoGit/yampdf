---
id: x-127b63b9
title: "Keep Preview controls accessible and refresh imported bundle changes"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T01:14:34.214Z
shipped-in:
  - "497e45a44ccbb315ca50c687dc6c881da3614a27"
  - "fc7bcaa80723a319a3e91f918d81706366b77238"
---

# x-127b63b9 — Keep Preview controls accessible and refresh imported bundle changes

## goal

Make the development Preview reflect its actual dependency changes and keep the custom dropdown behavior in sync with its native control.

## why

Audit V05 and V07 still match develop. Application modules feed the client build but the watcher only follows narrower roots. The original select can become disabled dynamically without the custom trigger reflecting it. The prior editor componentization remains the implementation baseline.

## non-goals

- Keep reduced-motion preferences and animated interaction on enabled controls.
- Keep file watching scoped to actual Preview inputs.

## slices

- global_gate: none

### S1 — Invalidate the client bundle when its imported workspace source changes
- **Status**: done
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/hot-reload.spec.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: type
- **Decisions**: Use the dependency information already available to the Preview bundler, preserving the existing debounce and CSS-only path. Exercise dependency edits inside the isolated test workspace.
- acceptance:
  - "`bun test apps/preview/tests/hot-reload.spec.ts --bail` proves that editing an actual client dependency outside the client folder updates the bundle and ETag, and unrelated changes leave it stable."
- criterion-evidence: 1 fail apps/preview/tests/hot-reload.spec.ts @50af647
- ledger: {"activeMs":870565,"agent":"gpt-6.2-sol","at":"2026-12-12T02:30:33.565Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-127b63b9-S1/watch-transitive-preview-inputs","wallMs":870565}
- shipped-in: `1e9a3172e6f4`
- criterion-evidence: 1 fail apps/preview/tests/hot-reload.spec.ts @50af647
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 fail apps/preview/tests/hot-reload.spec.ts @50af647
- criterion-evidence: 1 fail apps/preview/tests/hot-reload.spec.ts @50af647
- review-log: approved by gpt-5.6-luna — verified at 497e45a44ccb, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 1/1: (1) Fresh exact-delivery run passed 4/4 tests (65 assertions), including transitive workspace input updates, unrelated-change stability, missing-import recovery, a… — Independent exact-delivery review in owned worktree. Bun 1.4.3 hot-reload suite exited 0 in 95.58s; bun run typecheck exited 0. No product edits made.

### S2 — Reflect native disabled and label state in the animated dropdown
- **Status**: done
- **Files**: `apps/preview/src/client/dropdown.ui.ts`, `apps/preview/tests/dropdown.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep the original select state canonical. Propagate its accessible name, disabled state and focus behavior to the custom control without ignoring keyboard and reduced-motion behavior.
- acceptance:
  - "`bun test apps/preview/tests/dropdown.spec.ts --bail` covers dynamic disabled state, keyboard operation and the labelled trigger reported to accessibility consumers."
- criterion-evidence: 1 fail apps/preview/tests/dropdown.spec.ts @1cee822
- ledger: {"activeMs":369878,"agent":"gpt-6.2-sol","at":"2026-12-12T02:03:54.878Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-127b63b9-S2/accessible-animated-dropdown","wallMs":369878}
- shipped-in: `fc7bcaa80723`
- criterion-evidence: 1 fail apps/preview/tests/dropdown.spec.ts @1cee822
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 fail apps/preview/tests/dropdown.spec.ts @1cee822
- criterion-evidence: 1 fail apps/preview/tests/dropdown.spec.ts @1cee822
- review-log: approved by gpt-5.6-luna — verified at fc7bcaa80723, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 1/1: (1) Fresh exact-delivery run passed 4/4 tests (181 assertions), including dynamic disabled state, keyboard interaction, focus return, and accessible-name propagati… — Independent exact-delivery review in owned worktree. Bun 1.4.3 dropdown suite exited 0 in 32.66s; bun run typecheck exited 0. No product edits made.

### S3 — Recover hot reload when a previously missing import becomes available
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/hot-reload.spec.ts`
- **Gate**: type
- **Decisions**: Preserve the last successful bundle and debounced subscriptions while a dependency is unresolved. Use information already owned by the bundler or narrowly scoped recovery watches; do not make healthy builds watch unrelated workspace files. Reconcile back to the successful input graph and close temporary watches on recovery or shutdown.
- acceptance:
  - "`bun test apps/preview/tests/hot-reload.spec.ts --timeout 60000` starts the real Preview bundler, observes a rebuild error after importing a missing local file, recovers when that file is created without a second edit of its importer, and verifies the recovered asset plus healthy-state filtering."
  - "`bun run typecheck` and `bun run validate` pass."
- review-state: delegated
- follow-up: x-a1088acf

## acceptance

- `bun test apps/preview/tests/hot-reload.spec.ts --bail` proves that editing an actual client dependency outside the client folder updates the bundle and ETag, and unrelated changes leave it stable.
- `bun test apps/preview/tests/dropdown.spec.ts --bail` covers dynamic disabled state, keyboard operation and the labelled trigger reported to accessibility consumers.
- `bun test apps/preview/tests/hot-reload.spec.ts --timeout 60000` starts the real Preview bundler, observes a rebuild error after importing a missing local file, recovers when that file is created without a second edit of its importer, and verifies the recovered asset plus healthy-state filtering.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T01:14:40.094Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-127b63b9-all/work"}
