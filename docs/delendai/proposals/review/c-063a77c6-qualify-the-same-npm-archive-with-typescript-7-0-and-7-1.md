---
id: c-063a77c6
title: "Qualify the same npm archive with TypeScript 7.0 and 7.1"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T17:12:20.839Z
---

# c-063a77c6 — Qualify the same npm archive with TypeScript 7.0 and 7.1

## goal

Retain the existing TypeScript compatibility lanes and add the current stable TypeScript 7.1 compiler to the pinned same-archive consumer matrix.

## why

The staged 0.17.0 archive passed strict ESM and CommonJS typing on TypeScript 4.7.4, 5.9.3, 6.0.3 and 7.1.2. The reusable profile generator currently supplies only one native TypeScript compiler.

## non-goals

- No public SDK version or API change, registry publication, or new runtime requirement.

## slices

- global_gate: none

### S1 — Provision both pinned native TypeScript versions
- **Status**: review
- **Files**: `tools/scripts/package/consumer-runtime-pins.json`, `tools/scripts/package/consumer-runtime-profiles.script.ts`
- **Gate**: type
- **Decisions**: Preserve every existing compiler and add TypeScript 7.1.2 with registry-verified SHA-256 pins for the wrapper and matching Linux x64 package. Select native payload by compiler version. Exercise the same staged npm archive with the ordinary profile and consumer runners.
- acceptance:
  - "Run `bun tools/scripts/package/consumer-runtime-profiles.script.ts --help` and the normal pinned profile and consumer runtime commands against the exact staged npm tarball. Verify both supported TypeScript 7 versions and preserve earlier compiler lanes."
  - "Run `bun run typecheck` and `bun run validate`. "
- shipped-in: `215791b9d3bb`
- ledger: {"activeMs":52238,"agent":"gpt-6.2-sol","at":"2026-12-27T17:16:47.238Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-063a77c6-S1/typescript-7-1-compatibility","wallMs":52238}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/package/consumer-runtime-profiles.script.ts --help` and the normal pinned profile and consumer runtime commands against the exact staged npm tarball. Verify both supported TypeScript 7 versions and preserve earlier compiler lanes.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T17:12:27.351Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-063a77c6-all/work"}
