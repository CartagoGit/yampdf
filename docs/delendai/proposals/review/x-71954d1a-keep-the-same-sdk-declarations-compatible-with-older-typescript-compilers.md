---
id: x-71954d1a
title: "Keep the same SDK declarations compatible with older TypeScript compilers"
kind: fix
status: review
type: proposal
track: bindings
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:49:07.526Z
---

# x-71954d1a — Keep the same SDK declarations compatible with older TypeScript compilers

## goal

Allow older TypeScript consumers to compile against the same packaged YamPdf JavaScript and generated declarations while preserving current Node-style ESM/CJS exports.

## why

Strict synthetic consumers using TypeScript 4.1.6 and normal Node package lookup resolve the exact v0.8.2 package, but cannot parse inline type modifiers in generated declarations. Current TypeScript 4.7 through 7 package types are already verified on the same tarball. The build already includes a top-level types field for older module resolution.

## non-goals

- Create a second SDK package or declaration implementation, revive classic TypeScript resolution for node_modules, or change Node/runtime requirements.
- Do not publish to any registry or claim arbitrary compiler compatibility.

## slices

- global_gate: none

### S1 — Emit declarations with source-level type imports supported by older compilers
- **Status**: pending
- **Files**: `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/src/native.client.ts`
- **Gate**: e2e
- **Decisions**: Split mixed type/value import and export syntax in the binding source. Use the existing declaration build rather than a second handwritten file or package. Retain the package's root types fallback and separate exports for modern import and require. Compare exact JS bundles and compiler receipts for one rebuilt npm artifact.
- acceptance:
  - "`bun tools/scripts/package/build-ts-binding.script.ts` emits both declarations and unchanged runtime entrypoints."
  - "`bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts` proves strict old Node lookup and modern ESM/CJS compiler profiles with the same locally packed artifact."
  - "`bun run typecheck` and `bun run validate` exit 0."
- ledger: {"activeMs":397093,"agent":"gpt-6.2-sol","at":"2026-12-11T20:48:08.093Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-71954d1a-S1/preserve-legacy-typescript-declarations","wallMs":2228093}
- shipped-in: `3cb2ffa47655`

## acceptance

- `bun tools/scripts/package/build-ts-binding.script.ts` emits both declarations and unchanged runtime entrypoints.
- `bun tools/scripts/package/consumer-runtime-smoke.script.ts --binding=ts` proves strict old Node lookup and modern ESM/CJS compiler profiles with the same locally packed artifact.
- `bun run typecheck` and `bun run validate` exit 0.
