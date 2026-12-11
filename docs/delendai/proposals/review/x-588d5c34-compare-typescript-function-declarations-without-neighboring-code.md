---
id: x-588d5c34
title: "Compare TypeScript function declarations without neighboring code"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T03:00:41.104Z
---

# x-588d5c34 — Compare TypeScript function declarations without neighboring code

## goal

The release plan and generated changelog report changes to exported TypeScript function signatures and overloads without falsely reporting body or adjacent declaration changes.

## why

The computed v0.9.0 TypeScript changelog reports bindings/ts/src/index.ts::function:merge changed, although the exact upstream diff only adds mergeBytes and PdfBytes after an untouched merge. The surface analyzer captures a fixed source window and includes adjacent declarations and function bodies. The contract still justifies the pre-alpha component minor, so correct the generated detail before promotion.

## non-goals

- Do not change release classification policy, published surfaces, historical tags, or registry state.
- Do not rewrite other languages or change the signature treatment of unrelated TypeScript symbol kinds in this slice.

## slices

- global_gate: none

### S1 — Derive exported function signatures from the TypeScript syntax tree
- **Status**: pending
- **Files**: `tools/scripts/release/engine/surface.analyzer.ts`, `tools/scripts/release/engine/tests/fingerprint.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the existing TypeScript compiler dependency to identify exported top-level function declarations and their overload signatures. Exclude implementation bodies and neighboring text. Apply the same parser to both the tagged baseline and the candidate. Exercise real v0.9.0 planning before changing staged changelogs.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/ --bail` passes and proves an added adjacent function or changed body keeps an existing public signature stable while a changed parameter/return/overload changes it."
  - "`bun tools/scripts/release/engine/plan.script.ts --target=HEAD --json` still computes v0.9.0 pre-alpha with the binary TypeScript functions added and existing merge unchanged."
- ledger: {"activeMs":106736,"agent":"gpt-6.2-sol","at":"2026-12-11T03:07:53.736Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-588d5c34-S1/typescript-declaration-scan","wallMs":106736}
- shipped-in: `7c15c8f53e4a`

## acceptance

- `bun test tools/scripts/release/engine/tests/ --bail` passes and proves an added adjacent function or changed body keeps an existing public signature stable while a changed parameter/return/overload changes it.
- `bun tools/scripts/release/engine/plan.script.ts --target=HEAD --json` still computes v0.9.0 pre-alpha with the binary TypeScript functions added and existing merge unchanged.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T03:00:44.913Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-588d5c34-all/typescript-release-signatures"}
