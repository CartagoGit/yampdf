---
id: x-88a8f191
title: "Honor reduced motion on the mobile drawer backdrop"
kind: fix
status: done
type: proposal
track: release
date: 2027-01-01
delendai-version: 0.6.3
createdAt: 2027-01-01T22:57:22.234Z
shipped-in:
  - "186efcff6924fbba1238d0e6ac3614fa570e7ab6"
---

# x-88a8f191 — Honor reduced motion on the mobile drawer backdrop

## goal

Opening and closing the shared mobile navigation honors the motion preference on the dialog and its backdrop.

## why

Independent review of x-758e8ad8 and a Chromium probe confirmed zero drawer motion but a 280 ms backdrop fade under reduced motion.

## non-goals

- No change to the default timing, layout, navigation or focus model.

## slices

- global_gate: none

### S1 — Scope the slide and backdrop transitions to the normal motion preference
- **Status**: done
- **DependsOn**: [x-758e8ad8, x-58c0a533]
- **Files**: `libs/app-shell/_workspace-navigation.scss`, `apps/docs/tests/site-shell.spec.ts`
- **Gate**: type
- **Decisions**: Enable the dialog and backdrop transition rules only under no-preference. Test computed styles in Chromium on both hosted applications.
- acceptance:
  - "Run `bun test apps/docs/tests/site-shell.spec.ts` with reduced motion and default motion on the drawer and its backdrop."
  - "Run `bun run validate` and `git diff --check`."
- shipped-in: `c1435fb9ce42`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 186efcff6924, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) drawer-motion-gate.log: 3 site-shell tests pass, 0 fail, including measured reduced-motion zero transitions and default-motion drawer/backdrop transitions. (2) drawer-motion-gate.log: bun run validate PASS and git diff --check passed on commit c1435fb9ce42. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: drawer-motion-test.log, drawer-motion-gate.log

## acceptance

- Run `bun test apps/docs/tests/site-shell.spec.ts` with reduced motion and default motion on the drawer and its backdrop.
- Run `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":187297,"agent":"gpt-6.3-astra","at":"2027-01-01T22:57:26.624Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-88a8f191-all/drawer-motion","wallMs":187297}
