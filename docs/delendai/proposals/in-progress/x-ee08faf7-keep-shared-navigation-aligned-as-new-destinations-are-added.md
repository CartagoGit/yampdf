---
id: x-ee08faf7
title: "Keep shared navigation aligned as new destinations are added"
kind: fix
status: in-progress
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T11:48:21.812Z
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
- **Status**: pending
- **DependsOn**: [f-0b044d36]
- **Files**: `libs/app-shell/_chrome.scss`, `apps/docs/tests/site-shell.spec.ts`
- **Gate**: type
- **Decisions**: Use auto flow and test intermediate widths in a browser.
- acceptance:
  - "Run `bun test apps/docs/tests/site-shell.spec.ts` and verify desktop navigation does not orphan the final link."

## acceptance

- Run `bun test apps/docs/tests/site-shell.spec.ts` and verify desktop navigation does not orphan the final link.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-30T11:48:33.330Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-ee08faf7-all/fluid-navigation"}
