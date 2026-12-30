---
id: x-98943181
title: "Build the browser Sass compiler with the pinned CI toolchain"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T18:51:42.270Z
shipped-in:
  - "536258048a7f"
---

# x-98943181 — Build the browser Sass compiler with the pinned CI toolchain

## goal

Restore real stylesheet editing in the distributed static Preview on the pinned Bun release and current workstations.

## why

GitHub Docs job 163487854815 failed in SCSS. Pinned toolbox Bun 1.4.3 reproduces an undefined __require helper in the browser worker, while the same sources pass with Bun 1.5.0.

## non-goals

- No CI pin changes, network imports, or fallback that drops authored styles.

## slices

- global_gate: none

### S1 — Build and execute the isolated compiler across supported Bun builds
- **Status**: done
- **DependsOn**: [f-19127985, x-12b2eadb]
- **Files**: `apps/docs/src/server/build.script.ts`, `apps/preview/src/browser/studio-style.service.ts`, `apps/docs/tests/studio-style.spec.ts`
- **Gate**: type
- **Decisions**: Use one portable worker output, retain native worker diagnostics on test failures and verify real Sass compilation for both Bun toolchains.
- acceptance:
  - "Run `bun test apps/docs/tests/studio-style.spec.ts apps/docs/tests/playground.spec.ts` with pinned Bun and workstation Bun and verify compilation and export in Chromium."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `536258048a7f`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 536258048a7f, validate exit 0 and tests 31/31 claimed, no recorded run cited; acceptance 2/2: (1) PASS: compiler-pin.log and compiler-host.log show 15/15 each, 509 assertions per run, Bun 1.4.3 and 1.5.0; the real Docs Chromium Sass edit/export case passes … (2) PASS: bun run typecheck exited 0 in review unit; compiler-gate.log records bun run validate PASS. — Reviewed the IIFE-to-ESM worker output and module Worker construction in delivery bf7102b2a47297b59988dbd9a6750cfd50fb013b; both match the pinned Chromium execution evidence.

## acceptance

- Run `bun test apps/docs/tests/studio-style.spec.ts apps/docs/tests/playground.spec.ts` with pinned Bun and workstation Bun and verify compilation and export in Chromium.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":107648,"agent":"gpt-6.3-astra","at":"2026-12-30T18:51:45.311Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-98943181-all/studio-compiler","wallMs":107648}
