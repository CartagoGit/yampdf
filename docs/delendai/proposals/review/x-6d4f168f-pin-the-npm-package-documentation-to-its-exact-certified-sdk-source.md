---
id: x-6d4f168f
title: "Pin the npm package documentation to its exact certified SDK source"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T04:18:49.145Z
---

# x-6d4f168f — Pin the npm package documentation to its exact certified SDK source

## goal

Make the npm README meet the exact-source documentation requirement before alpha and verify the link against the packaged bytes.

## why

The public 0.18.2 README links to the repository landing page and the TypeScript Pages guide. It has no direct link to the SDK at the certified source revision, and npm metadata supplies no gitHead. The signed npm provenance already identifies the certified revision.

## non-goals

- No re-publication of historical npm tarballs, new npm package identity, version override, or lifecycle promotion.

## slices

- global_gate: none

### S1 — Project and verify the exact TypeScript source link in the registry archive
- **Status**: review
- **Files**: `product/yampdf/bindings/ts/README.md`, `tools/scripts/package/npm-native-pack.script.ts`, `tools/scripts/package/registry-candidate.script.ts`, `new:tools/scripts/package/npm-package-readme.service.ts`, `new:tools/scripts/package/npm-package-readme.spec.ts`
- **Gate**: type
- **Decisions**: Use an explicit SDK source link in the canonical README. Project only that link to the certified Git object ID when packing public inputs, and verify the staged README against its exact tagged source. Keep the existing location, registry identity and Pages links. Check current scheme and source without retroactively requiring the new link in historical immutable archives.
- acceptance:
  - "Run `bun test tools/scripts/package/npm-package-readme.spec.ts` with a packaged exact source link, a malformed revision, duplicate marker and an altered packaged README. Check that the already published 0.18.2 documentary bytes remain admissible."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `90715f2541fb`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/npm-package-readme.spec.ts` with a packaged exact source link, a malformed revision, duplicate marker and an altered packaged README. Check that the already published 0.18.2 documentary bytes remain admissible.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":135069,"agent":"gpt-6.2-sol","at":"2026-12-28T04:18:54.931Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-6d4f168f-all/exact-npm-package-source-documentation","wallMs":135069}
