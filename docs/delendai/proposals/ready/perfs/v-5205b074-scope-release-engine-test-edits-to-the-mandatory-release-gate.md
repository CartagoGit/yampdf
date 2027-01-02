---
id: v-5205b074
title: "Scope release-engine test edits to the mandatory release gate"
kind: perf
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T14:39:06.734Z
---

# v-5205b074 — Scope release-engine test edits to the mandatory release gate

## goal

Avoid rebuilding unrelated runtimes for changes limited to Release Engine specs that the always-on release gate already runs.

## why

YamPdf PR #110 exercised the broad tools/** matcher after maintenance in the release engine. Release Engine specs already run under the always-on gate, so edits limited to that suite should inherit prior runtime coverage when valid rather than rebuild Core, bindings and Preview again.

## non-goals

- Keep production release tooling, package fixture inputs, workflow changes and invalid or missing inheritance on their existing conservative paths.

## slices

- global_gate: none

### S1 — Keep gate-only specifications out of runtime selection
- **Status**: pending
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `docs/planning/06-quality-ci.md`
- **Gate**: type
- **Decisions**: Exclude only the Release Engine .spec.ts subtree entries from broad Core, bindings and Preview patterns. Keep production inputs overriding exclusions. Assert the always-on required release check still directly executes all tests in that directory.
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts` with valid, missing and mixed candidate coverage. Confirm pure Release Engine specs use valid inherited runtime evidence while production release code and absent prior evidence still require runtime jobs."
  - "Run `bun run validate` and `bun run typecheck` without changes to the hosted workflow or release PR."

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts` with valid, missing and mixed candidate coverage. Confirm pure Release Engine specs use valid inherited runtime evidence while production release code and absent prior evidence still require runtime jobs.
- Run `bun run validate` and `bun run typecheck` without changes to the hosted workflow or release PR.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T14:39:16.067Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-5205b074-all/release-engine-test-certification-scope"}
