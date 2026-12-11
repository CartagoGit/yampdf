---
id: c-d9c43c7e
title: "Keep the Node 18 package checks on setup-node v7"
kind: chore
status: review
type: proposal
track: quality
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T02:48:34.583Z
---

# c-d9c43c7e — Keep the Node 18 package checks on setup-node v7

## goal

Integrate the reviewed Dependabot setup-node upgrade for PR, nightly and release checks while preserving the explicit Node 18 consumer and cache settings.

## why

Dependabot PR #26 changes three setup-node uses and its exact workflow passed. Upstream v7 removed the dummy NODE_AUTH_TOKEN fallback only for registry configuration. None of the three calls supplies registry-url; each reads .github/.node-version and disables package-manager caching. Keep identical version and archive smoke coverage on the latest develop.

## non-goals

- Do not change the tested Node version, enable caching, change the release workflow trigger, or publish packages.

## slices

- global_gate: none

### S1 — Migrate the three existing setup-node actions together
- **Status**: pending
- **Files**: `.github/workflows/pr.yml`, `.github/workflows/nightly.yml`, `.github/workflows/release.yml`
- **Gate**: e2e
- **Decisions**: Use the reviewed v7 action at the three existing call sites and retain explicit no-cache and fixed client Node settings. Verify the current packaged offline Node 18 consumer and exact hosted workflow properties.
- acceptance:
  - "`bun run validate` passes and the only three action changes preserve their original Node version file and cache option."
  - "`bun tools/scripts/package/node18-smoke.script.mjs` passes when run using the configured Node 18 runtime and the native product archive."
- ledger: {"activeMs":346945,"agent":"gpt-6.2-sol","at":"2026-12-11T02:56:30.945Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-d9c43c7e-S1/update-setup-node-v7","wallMs":346945}
- shipped-in: `a7d3d232be82`

## acceptance

- `bun run validate` passes and the only three action changes preserve their original Node version file and cache option.
- `bun tools/scripts/package/node18-smoke.script.mjs` passes when run using the configured Node 18 runtime and the native product archive.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T02:48:38.190Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-d9c43c7e-all/setup-node-v7"}
