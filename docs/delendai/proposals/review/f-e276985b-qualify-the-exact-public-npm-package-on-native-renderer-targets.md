---
id: f-e276985b
title: "Qualify the exact public npm package on native renderer targets"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T13:37:51.334Z
---

# f-e276985b — Qualify the exact public npm package on native renderer targets

## goal

Install the currently released npm package through the ordinary registry on each native target with a pinned browser, then verify SDK identity, managed worker identity and real PDF behavior.

## why

Public release 0.51.0 carries nine qualified Linux x64 glibc consumer lanes. The existing macOS, Windows and Linux ARM smoke checks use archives built from the checkout, so they cannot qualify the installed public npm version.

## non-goals

- Publishing, changing package versions or runtime support, enrolling RubyGems, or claiming complete multi-SDK qualification. Host-disconnected warm proof remains a separate requirement on native targets.

## slices

- global_gate: none

### S1 — Add a read-only native public npm consumer matrix
- **Status**: review
- **Files**: `new:.github/workflows/public-npm-consumer.yml`, `new:tools/scripts/package/public-npm-native-proof.script.ts`, `new:tools/scripts/package/public-npm-native-proof.spec.ts`
- **Gate**: type
- **Decisions**: Bind a reconciled annotated project release to its npm receipt, exact SDK source tag and official worker manifest. Install the exact npm version without executing lifecycle scripts in an isolated home, render and inspect cold and warm A5 PDFs, verify PDF.js text and geometry as an independent oracle, compare native cache identities, and check cleanup. Run on Linux x64 and ARM64, macOS x64 and ARM64 and Windows x64, which have pinned managed browsers. Use the existing Linux offline toolbox proof for physically disconnected execution and label the native warm proof by the product offline policy. The workflow is read-only and manual.
- acceptance:
  - "Run `bun test tools/scripts/package/public-npm-native-proof.spec.ts` to cover release receipt identity, isolated process configuration and A5 PDF geometry."
  - "Run `bun run typecheck`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`."
  - "Run `bun tools/scripts/package/public-npm-native-proof.script.ts v0.51.0 --live` and verify the hosted native matrix for the same public package and all five managed-browser targets."
- shipped-in: `06a484295ec0`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/public-npm-native-proof.spec.ts` to cover release receipt identity, isolated process configuration and A5 PDF geometry.
- Run `bun run typecheck`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`.
- Run `bun tools/scripts/package/public-npm-native-proof.script.ts v0.51.0 --live` and verify the hosted native matrix for the same public package and all five managed-browser targets.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":427051,"agent":"gpt-6.2-sol","at":"2026-12-28T13:37:56.457Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-e276985b-all/public-npm-platforms","wallMs":427051}
