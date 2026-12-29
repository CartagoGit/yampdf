---
id: x-4fe53d04
title: "Resolve release fixture dependencies from the locked checkout offline"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T15:42:16.926Z
---

# x-4fe53d04 — Resolve release fixture dependencies from the locked checkout offline

## goal

Make isolated release scripts independent of Bun auto-install and the registry cache in hosted gates.

## why

On 915b43d5e push job 162605478121 failed to resolve TypeScript in the pre-alpha recovery fixture while the paired PR passed. Two other fixture callers each set up their own copy of this dependency. Every engine fixture should provide the same installed version without network access.

## non-goals

- No changes to package identity, version semantics, production dependencies or release acceptance.

## slices

- global_gate: none

### S1 — Share offline dependency setup across temporary release repositories
- **Status**: review
- **Files**: `tools/scripts/release/engine/tests/fixture.helper.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`, `tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts`
- **Gate**: type
- **Decisions**: Use the project's installed TypeScript in every copy of the test engine and explicitly prevent implicit installs in the child processes. Retain the exact pre-alpha rejection checks.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/ --timeout 60000 --parallel=2` with an isolated empty Bun install cache and confirm all release tests pass without automatic installation."
  - "Run `bun run validate` and verify the release still changes only PHP and Downloads."
- shipped-in: `3bacee4f3b45`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/release/engine/tests/ --timeout 60000 --parallel=2` with an isolated empty Bun install cache and confirm all release tests pass without automatic installation.
- Run `bun run validate` and verify the release still changes only PHP and Downloads.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":3362000,"agent":"gpt-6.3-astra","at":"2026-12-29T15:42:32.121Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-4fe53d04-all/offline-release-fixtures","wallMs":9832000}
