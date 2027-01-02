---
id: x-af2218ba
title: "Prove automatic candidate compaction through ordinary release entrypoints"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T19:44:37.649Z
---

# x-af2218ba — Prove automatic candidate compaction through ordinary release entrypoints

## goal

Close the independent review coverage gap for x-e6aca777 by exercising automatic candidate compaction through normal preparation and record operations and making lock readiness deterministic.

## why

x-e6aca777 landed e0c3a65b8 with source hooks and direct cache tests, and an actual offline PHP preparation and verification. Independent review found no source blocker but requires evidence that entrypoints compact historical owned output as specified; the lock contention regression currently waits a fixed 100 ms rather than observing acquisition.

## non-goals

- No registry writes, deployment, unrestricted removal of checkpoints or changes to release version identity.
- Use synthetic historical receipts solely in isolated test repositories. Do not treat them as empirical public publication or touch real ledger.

## slices

- global_gate: none

### S1 — Exercise actual candidate preparation and Git/npm recording with deterministic lock proof
- **Status**: review
- **Files**: `tools/scripts/cache/release-candidate-cache.spec.ts`, `new:tools/scripts/cache/release-candidate-entrypoints.spec.ts`, `tools/scripts/release/engine/record-npm.script.ts`, `tools/scripts/release/engine/tests/record-npm.spec.ts`, `docs/repository-cache-lifecycle.md`
- **Gate**: type
- **Decisions**: Reuse the existing stable flock readiness pattern, existing record-npm fixture with injected verified registry and GitHub observations, and isolated exact source CLI fixture for prepare and Git record. Keep the current and pending candidate protected, compact only exact historical archive evidence and retain receipt. Invoke compaction at successful recordNpmPublication entrypoint so programmatic and CLI callers share behavior. Do not require real network or registry writes in fixture. Record actual toolbox marker outcome separately and review x-e6 acceptance alongside this followup.
- acceptance:
  - "Run `bun test tools/scripts/cache/release-candidate-cache.spec.ts tools/scripts/cache/release-candidate-entrypoints.spec.ts tools/scripts/release/engine/tests/record-npm.spec.ts --bail`; prove real normal prepare and Git/npm record operations compact exact historical owned archives and leave current/pending/unsafe untouched, deterministic acquired-lock protection, no registry writes."
  - "Run `bun run typecheck` and `bun run validate`. Record actual offline PHP prepare/verify owner marker inactive and scratch cleanup distinctly from synthetic historical compaction fixture."
- shipped-in: `4e6e75962089`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/cache/release-candidate-cache.spec.ts tools/scripts/cache/release-candidate-entrypoints.spec.ts tools/scripts/release/engine/tests/record-npm.spec.ts --bail`; prove real normal prepare and Git/npm record operations compact exact historical owned archives and leave current/pending/unsafe untouched, deterministic acquired-lock protection, no registry writes.
- Run `bun run typecheck` and `bun run validate`. Record actual offline PHP prepare/verify owner marker inactive and scratch cleanup distinctly from synthetic historical compaction fixture.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":278123,"agent":"gpt-6.2-sol","at":"2026-12-20T19:44:46.769Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-af2218ba-all-G21/prove-candidate-compaction-entrypoints","wallMs":278123}
