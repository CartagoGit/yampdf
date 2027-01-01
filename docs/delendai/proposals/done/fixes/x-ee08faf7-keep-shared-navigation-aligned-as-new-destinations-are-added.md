---
id: x-ee08faf7
title: "Keep shared navigation aligned as new destinations are added"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T11:48:21.812Z
shipped-in:
  - "50a0ae7894bc"
---

# x-ee08faf7 — Keep shared navigation aligned as new destinations are added

## goal

Keep desktop navigation in one aligned row and preserve the phone drawer.

## why

The fifth link wraps onto an orphan line in the shared navigation.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Fit navigation to its destinations
- **Status**: done
- **DependsOn**: [f-0b044d36]
- **Files**: `libs/app-shell/_chrome.scss`, `apps/docs/tests/site-shell.spec.ts`
- **Gate**: type
- **Decisions**: Use auto flow and test intermediate widths in a browser.
- acceptance:
  - "Run `bun test apps/docs/tests/site-shell.spec.ts` and verify desktop navigation does not orphan the final link."
- shipped-in: `50a0ae7894bc`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6.1-sol
- review-log: approved by gpt-6.1-sol — verified at 50a0ae7894bc, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 1/1: (1) Independently executed full site-shell.spec.ts in pinned Chromium:3/3 tests PASS,285 assertions. Desktop widths768/1241/1280/1440 verify one nav row, no clippe… — Inspected complete shipped grid-auto-flow navigation patch and intermediate-width browser assertions. Earlier drawer-motion-test.log and fade-docs.log corroborate adjacent behavior; verdict rests on fresh /tmp/preview-jan02-shell.log. Review-unit source identical to tested root; no native builds. Existing independent typecheck/full gate proof applies to unchanged slice source.

## acceptance

- Run `bun test apps/docs/tests/site-shell.spec.ts` and verify desktop navigation does not orphan the final link.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":137449,"agent":"gpt-6.3-astra","at":"2026-12-30T11:48:33.330Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-ee08faf7-all/fluid-navigation","wallMs":137449}
