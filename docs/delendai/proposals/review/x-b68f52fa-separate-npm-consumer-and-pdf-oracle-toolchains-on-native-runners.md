---
id: x-b68f52fa
title: "Separate npm consumer and PDF oracle toolchains on native runners"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T13:48:49.432Z
---

# x-b68f52fa — Separate npm consumer and PDF oracle toolchains on native runners

## goal

Rerun the exact ordinary public npm qualification on sandbox-capable native runners using the Node support floor for the installed SDK and the repository Node LTS for PDF.js.

## why

Run 52307962301 exposed two independent fixture failures: current PDF.js requires a newer runtime than the Node 18 SDK floor, and hosted Ubuntu 24.04 Chromium closed stderr before DevTools. Native Linux x64 default rendering passed locally. The current proof must report these scopes accurately.

## non-goals

- Disabling Chromium sandbox, claiming Ubuntu 24.04 support from an Ubuntu 22.04 result, changing the published npm package, or publishing to any registry.

## slices

- global_gate: none

### S1 — Keep Node 18 for the SDK and pin the independent oracle to Node LTS
- **Status**: review
- **DependsOn**: [f-e276985b]
- **Files**: `.github/workflows/public-npm-consumer.yml`, `tools/scripts/package/public-npm-native-proof.script.ts`, `tools/scripts/package/public-npm-native-proof.spec.ts`
- **Gate**: type
- **Decisions**: Capture the setup-node floor executable and its bundled npm before selecting the checked-in LTS Node for PDF.js. Use the existing Ubuntu 22.04 managed-worker runner images for Linux x64 and ARM64, require user-namespace support there and keep the sandbox active. Record the runner and both Node toolchains in each receipt. Preserve the Ubuntu 24.04 failure as separate uncovered evidence.
- acceptance:
  - "Run `bun test tools/scripts/package/public-npm-native-proof.spec.ts`, `bun run typecheck`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`."
  - "Run `bun tools/scripts/package/public-npm-native-proof.script.ts v0.51.0 linux-x64-glibc --live` with a separate Node 18 executable and its matching npm against an LTS oracle, then verify the hosted matrix for the same package."
- shipped-in: `6d3de3d0134f`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/public-npm-native-proof.spec.ts`, `bun run typecheck`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`.
- Run `bun tools/scripts/package/public-npm-native-proof.script.ts v0.51.0 linux-x64-glibc --live` with a separate Node 18 executable and its matching npm against an LTS oracle, then verify the hosted matrix for the same package.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":139000,"agent":"gpt-6.2-sol","at":"2026-12-28T13:48:56.669Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-b68f52fa-all/public-npm-runner-toolchains","wallMs":139000}
