---
id: x-0f3b522b
title: "Preserve the TypeScript public inspection type and compare exported names independently"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T04:30:03.724Z
shipped-in:
  - "2704ba6c344b"
---

# x-0f3b522b — Preserve the TypeScript public inspection type and compare exported names independently

## goal

Real releases distinguish compatible TypeScript source reorganizations from public API changes.

## why

The first v0.10.0 plan attributes several breaking API changes to a compatible inspection interface move and a sibling added to a named export declaration. The public inspection interface should stay at its established declaration and each named export should have its own AST-bounded signature.

## non-goals

- Do not change transport responses or package layouts.

## slices

- global_gate: none

### S1 — Keep the public type and classify independent named exports
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/src/client.service.ts`, `tools/scripts/release/engine/surface.analyzer.ts`, `tools/scripts/release/engine/tests/engine.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep the existing public InspectResult interface declaration and consume its type in the worker client. Extract one re-export signature per TypeScript named export. Keep the existing re-export deduplication and independently test sibling, alias and source changes.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/ --timeout 60000` verifies previous public symbols and independent named exports, and the real v0.10.0 plan reports no removed or changed TypeScript symbols for renderer-compatible merges."
- ledger: {"activeMs":85502,"agent":"gpt-6.2-sol","at":"2026-12-11T04:36:57.502Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/x-0f3b522b-S1/preserve-typescript-export-surface","wallMs":85502}
- shipped-in: `e7cbf836f975`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 2704ba6c344b, validate exit 0 and tests 145/145 claimed, no recorded run cited; acceptance 1/1: (1) 145 passed 0 failed across 11 files (51s) in the review worktree AFTER merging origin/develop (so against 2704ba6c's tree) including the new 'surface: TypeScri… — Verified in the review worktree against the re-delivery 2704ba6c344b (my origin/develop merge included it before the runs): the public InspectResult interface survives, one re-export signature per named export is extracted, sibling/alias/source classifications are independently asserted, deduplication kept, and the full release-engine suite (145) plus validate and typecheck are green
- review-attribution: gpt-6.2-sol from commit 2704ba6c344b names refs/heads/wip/fix/gpt-6.2-sol/x-0f3b522b-S1/preserve-typescript-export-surface (2704ba6c344b1bda256c38d6006cd0424467db1b), opened by gpt-5.6-luna

## acceptance

- `bun test tools/scripts/release/engine/tests/ --timeout 60000` verifies previous public symbols and independent named exports, and the real v0.10.0 plan reports no removed or changed TypeScript symbols for renderer-compatible merges.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T04:30:07.382Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-0f3b522b-all/preserve-typescript-export-surface"}
