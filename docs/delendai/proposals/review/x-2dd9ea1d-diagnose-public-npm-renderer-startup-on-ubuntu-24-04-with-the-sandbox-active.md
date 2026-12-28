---
id: x-2dd9ea1d
title: "Diagnose public npm renderer startup on Ubuntu 24.04 with the sandbox active"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T14:07:37.690Z
---

# x-2dd9ea1d — Diagnose public npm renderer startup on Ubuntu 24.04 with the sandbox active

## goal

Run the same ordinary npm render on Ubuntu 24.04 and report the evidence needed to distinguish a sandbox or loader problem from an unexplained browser exit.

## why

On both Ubuntu 24.04 runners the exact npm package stopped before Chromium announced DevTools, while the verified Ubuntu 22.04 lanes passed. The core deliberately omits raw Chromium stderr, so the prior failure cannot identify the host constraint.

## non-goals

- Changing host security policy, accepting a failed renderer as supported, modifying the released package, and publishing a package or deploying.

## slices

- global_gate: none

### S1 — Select the Ubuntu runner and classify bounded diagnostics from the exact activated browser
- **Status**: review
- **DependsOn**: [x-b68f52fa]
- **Files**: `.github/workflows/public-npm-consumer.yml`, `tools/scripts/package/public-npm-native-proof.script.ts`, `tools/scripts/package/public-npm-native-proof.spec.ts`
- **Gate**: type
- **Decisions**: Keep Ubuntu 22.04 as the default. Add an explicit Ubuntu 24.04 selection that reruns ordinary npm qualification, records the unprivileged user namespace check, and only diagnoses a failed cold render by executing a bounded blank document with the exact activated Chromium and the normal sandbox. Output fixed categories, never raw browser stderr. Preserve the existing failure and cleanup semantics.
- acceptance:
  - "Run `bun test tools/scripts/package/public-npm-native-proof.spec.ts tools/scripts/package/public-npm-hosted-proof.spec.ts`, `bun run typecheck`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`."
  - "Run `gh workflow run public-npm-consumer.yml --ref develop -f release_tag=v0.51.0 -f linux_runner_release=24.04` and inspect the two Ubuntu lanes independently."
- shipped-in: `33e7344dd7d8`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/public-npm-native-proof.spec.ts tools/scripts/package/public-npm-hosted-proof.spec.ts`, `bun run typecheck`, `bun run validate`, and `bun tools/scripts/ci/workflows.script.ts`.
- Run `gh workflow run public-npm-consumer.yml --ref develop -f release_tag=v0.51.0 -f linux_runner_release=24.04` and inspect the two Ubuntu lanes independently.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":160715,"agent":"gpt-6.2-sol","at":"2026-12-28T14:07:43.621Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-2dd9ea1d-all/noble-renderer-diagnostics","wallMs":160715}
