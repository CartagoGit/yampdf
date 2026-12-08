---
id: f-5f1cf4bb
title: "Release planning runs through delendai's per-component versioning"
kind: feat
status: in-progress
type: proposal
track: release
date: 2026-12-08
delendai-version: 0.4.9
createdAt: 2026-12-08T04:39:54.911Z
last-transition-id: 5ac8d39c-2886-4078-9c2f-996cb46bb01b
last-correlation-id: 5ac8d39c-2886-4078-9c2f-996cb46bb01b
last-transition-from: ready
last-transition-at: 2026-12-08T04:44:55.739Z
---

# f-5f1cf4bb — Release planning runs through delendai's per-component versioning

## goal

`bun run release:plan` asks delendai's changelog plugin (strategy components, directory releases) and gives the same bumps, rules and publish order as the release engine, which keeps reading the same registry.

## why

The release engine and delendai's per-component versioning decide the same thing from the same registry; one source of truth means the project reads its plan from the plugin every project gets, while CI keeps the engine until delendai runs there.

## non-goals

- Removing the release engine: release.script.ts, record/prepare, validate and the CI workflows keep using it.
- Changing any component's version or publishing anything.

## slices

- global_gate: none

### S1 — Registry contracts may be a list and release:plan asks delendai
- **Status**: pending
- **Files**: `delendai.config.json`, `package.json`, `releases/components.json`, `tools/scripts/release/engine/fingerprint.service.ts`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/tests/fingerprint.spec.ts`
- **Gate**: none
- **Decisions**: A contract is a path or a list of paths; core lists the job schema and the transport, the bindings and the preview list the transport, so every hash stays what it was. release:plan stays on the engine (CI, docs and proposals in review read its baselines); release:plan:delendai asks the plugin.
- acceptance:
  - "`bun test tools/scripts/release/engine` passes"
  - "`bun run release:plan:delendai` and `bun run release:plan` decide the same bumps, rules and publish order"
  - "`bun test tools/scripts/release/engine/tests/fingerprint.spec.ts` proves a list contract hashes every listed path and a one-path list hashes as the path"
  - "`bun run validate` exits 0"

## acceptance

- `bun test tools/scripts/release/engine` passes
- `bun run release:plan:delendai` and `bun run release:plan` decide the same bumps, rules and publish order
- `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts` proves a list contract hashes every listed path and a one-path list hashes as the path
- `bun run validate` exits 0

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"claude-opus-5-5","at":"2026-12-08T04:39:57.946Z","generation":1,"models":[{"model":"claude-opus-5-5","role":"primary"}],"phase":"create","unit":"wip/create/claude-opus-5-5/f-5f1cf4bb-all/release-plan-via-delendai"}
