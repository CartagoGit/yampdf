---
id: x-18c90c9c
title: "Use the certified worker ahead of legacy npm candidates"
kind: fix
status: review
type: proposal
track: distribution
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T03:16:01.901Z
---

# x-18c90c9c — Use the certified worker ahead of legacy npm candidates

## goal

Make the single-package npm SDK use the exact worker selected by its release manifest even when a legacy platform package is installed.

## why

A clean outside-workspace installation of public yampdf 0.11.4 successfully rendered CSS with the matching verified Linux glibc cache. Adding a local synthetic legacy platform package with version 0.0.0 and an executable that exits 19 made rendering fail with worker exit 19. client.service.ts chooses first existing legacy path before reading the manifest. This invalidates the package's platform-specific worker guarantee.

## non-goals

- Removing the explicit YAMPDF_WORKER override or supported manifestless slim and workspace layouts.
- Changing public npm state, worker binary bytes, or Sass provisioning.

## slices

- global_gate: none

### S1 — Prefer the manifest for modern npm distribution and preserve manifestless layouts
- **Status**: review
- **Files**: `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `tools/scripts/package/npm-native-smoke.script.ts`
- **Gate**: type
- **Decisions**: Resolve an explicit override first under its existing contract. If a target is supported and the package carries a release manifest, verify it and choose cache or download under the existing integrity rules before probing any legacy binary. Retain legacy and slim/workspace resolution only for an absent manifest. Missing, corrupt or incompatible manifested worker receipts must fail closed instead of reverting to a guessed executable. Test a genuine local package in an isolated consumer with a synthetic legacy binary that must never execute.
- acceptance:
  - "`bun test product/yampdf/bindings/ts/test/distribution.test.ts --bail` proves certified worker wins, corrupt manifest is rejected, and explicit and manifestless paths retain behavior."
  - "`bun run typecheck` and `bun run validate` exit 0."
- ledger: {"activeMs":458896,"agent":"gpt-6-luna","at":"2026-12-14T03:27:27.896Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-18c90c9c-S1/certified-worker-precedence","wallMs":458896}
- shipped-in: `467de81caa03`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun test product/yampdf/bindings/ts/test/distribution.test.ts --bail` proves certified worker wins, corrupt manifest is rejected, and explicit and manifestless paths retain behavior.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T03:16:08.317Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-18c90c9c-all-G2/work"}
