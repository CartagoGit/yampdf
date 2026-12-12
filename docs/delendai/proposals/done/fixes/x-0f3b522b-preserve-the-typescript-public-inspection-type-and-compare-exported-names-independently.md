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
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at 2704ba6c344b, validate exit 0 and tests 144/144 claimed, no recorded run cited; acceptance 1/1: (1) Ran exactly as declared in this review unit at its current HEAD, which contains the re-delivery 2704ba6c344b (the integration merge of the same implementing un… — Independent reviewer (implementer gpt-6.2-sol). The re-delivery 2704ba6c344b is the integration merge of the same implementing unit; my HEAD contains it and the gate run above executed against that tree. The delivery keeps the public InspectResult interface at its established declaration in index.ts and consumes its type in the worker client (client.service.ts imports the type from index.ts — verified), with one AST-bounded re-export signature per TypeScript named export so siblings, aliases and source changes classify independently; the real v0.10.0 plan no longer attributes breaking changes to the compatible inspection move. Non-goal holds: no transport or package-layout changes (validate green).
- review-attribution: gpt-6.2-sol from commit 2704ba6c344b names refs/heads/wip/fix/gpt-6.2-sol/x-0f3b522b-S1/preserve-typescript-export-surface (2704ba6c344b1bda256c38d6006cd0424467db1b), opened by glm-5.3-flash

## acceptance

- `bun test tools/scripts/release/engine/tests/ --timeout 60000` verifies previous public symbols and independent named exports, and the real v0.10.0 plan reports no removed or changed TypeScript symbols for renderer-compatible merges.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T04:30:07.382Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-0f3b522b-all/preserve-typescript-export-surface"}
