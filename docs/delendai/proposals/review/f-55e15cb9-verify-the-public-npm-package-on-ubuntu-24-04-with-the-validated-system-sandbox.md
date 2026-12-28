---
id: f-55e15cb9
title: "Verify the public npm package on Ubuntu 24.04 with the validated system sandbox"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T14:50:00.446Z
---

# f-55e15cb9 — Verify the public npm package on Ubuntu 24.04 with the validated system sandbox

## goal

Run an ordinary exact npm installation and independent PDF verification with the opt-in on both restricted Ubuntu 24.04 architectures after the package is published.

## why

The protected sandbox candidate has verified local package artifacts on both architectures. The existing public npm matrix only exercises the ordinary browser path and must not conflate system-helper receipts with default installs.

## non-goals

- Publishing a registry package, altering the prepared 0.52.0 release candidate, changing sandbox policy, or qualifying another SDK.

## slices

- global_gate: none

### S1 — Share the verified Ubuntu host setup and admit its exact public npm receipts
- **Status**: review
- **DependsOn**: [x-805781dd, f-5825ea7e]
- **Files**: `.github/workflows/ubuntu-system-sandbox-proof.yml`, `tools/scripts/package/public-npm-native-proof.script.ts`, `tools/scripts/package/public-npm-hosted-proof.script.ts`, `tools/scripts/package/public-npm-native-proof.spec.ts`, `tools/scripts/package/public-npm-hosted-proof.spec.ts`, `new:tools/scripts/package/ubuntu-system-sandbox-evidence.service.ts`
- **Gate**: type
- **Decisions**: Use the tested Ubuntu workflow setup in candidate and public modes. Public mode installs the recorded package from npm with the pinned consumer Node and independent PDF.js at the repository LTS. Pass the sandbox opt-in only to the render consumer, bind it to a verified host helper and kernel restriction, and verify and report the two receipts separately from the five-target default matrix.
- acceptance:
  - "Run `bun test tools/scripts/package/public-npm-native-proof.spec.ts tools/scripts/package/public-npm-hosted-proof.spec.ts`, `bun run typecheck` and `bun run validate`."
  - "Once npm is certified, published and recorded, run `gh workflow run ubuntu-system-sandbox-proof.yml --ref develop -f public_project_tag=v0.52.0` and validate the captured exact Ubuntu public matrix."
- shipped-in: `399796d83d3f`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/public-npm-native-proof.spec.ts tools/scripts/package/public-npm-hosted-proof.spec.ts`, `bun run typecheck` and `bun run validate`.
- Once npm is certified, published and recorded, run `gh workflow run ubuntu-system-sandbox-proof.yml --ref develop -f public_project_tag=v0.52.0` and validate the captured exact Ubuntu public matrix.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":317090,"agent":"gpt-6.2-sol","at":"2026-12-28T14:50:06.195Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-55e15cb9-all/public-npm-ubuntu-system-sandbox","wallMs":1198090}
