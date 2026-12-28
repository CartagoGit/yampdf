---
id: x-ce09e0f2
title: "Link the certified C and C++ SDK to its public documentation and exact source"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T01:40:35.768Z
---

# x-ce09e0f2 — Link the certified C and C++ SDK to its public documentation and exact source

## goal

Make the native archive README link to Pages and to the exact header and C99/C++11 example source without rewriting historical assets.

## why

The verified public native SDK 0.17.1 README has exact Git source links but no Pages link. The release acceptance requires both.

## non-goals

- Do not replace an immutable GitHub release asset, deploy Pages, or expand the public platform claim.

## slices

- global_gate: none

### S1 — Use versioned native package guide content in the archive and release fingerprint
- **Status**: review
- **Files**: `tools/scripts/package/build-package.script.ts`, `new:tools/scripts/package/native-sdk-readme.service.ts`, `new:tools/scripts/package/native-sdk-readme.spec.ts`, `releases/components.json`
- **Gate**: type
- **Decisions**: Extract the native README generator from the general package script and include its file in the Core release fingerprint. Keep the existing Linux x64 glibc and ABI claims, add the existing public Pages link and use exact source for the header, examples and packaging guide.
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Scenario: The native README retains the CMake and integrity instructions, uses the exact candidate revision for repository links, and adds a reachable YamPdf Pages link. The release engine recognizes this native archive documentation as a Core input."
- shipped-in: `7bb224211b8e`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Scenario: The native README retains the CMake and integrity instructions, uses the exact candidate revision for repository links, and adds a reachable YamPdf Pages link. The release engine recognizes this native archive documentation as a Core input.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":469204,"agent":"gpt-6.2-sol","at":"2026-12-28T01:40:43.796Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-ce09e0f2-all/native-sdk-certified-documentation","wallMs":469204}
