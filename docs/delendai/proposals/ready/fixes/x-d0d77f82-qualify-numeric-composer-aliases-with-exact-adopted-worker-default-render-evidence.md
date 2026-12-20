---
id: x-d0d77f82
title: "Qualify numeric Composer aliases with exact adopted-worker default-render evidence"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T14:33:41.737Z
---

# x-d0d77f82 — Qualify numeric Composer aliases with exact adopted-worker default-render evidence

## goal

Defer public PHP numeric aliases until an installed candidate proves default rendering through its independently adopted published worker, without blocking the prerequisite core release.

## why

Actual clean npm0.15.1 inspect succeeds but default HTML fails ENGINE_UNAVAILABLE. PHP currently adopts core0.11.2 and cannot claim a corrected default installation solely from version/tag alignment. New worker publication and subsequent PHP adoption require two staged releases to avoid an artifact-admission deadlock.

## non-goals

- No source implementation until scope confirmed; no direct registry or tag mutation in this design slice.
- No explicit engine override, warm cache, inspect-only smoke or managed opt-in is accepted as default-render proof.
- No loss or rewriting of deferred PHP versions, historical tags or publication receipts.

## slices

- global_gate: none

### S1 — Add fail-closed alias qualification and staged release evidence
- **Status**: pending
- **Files**: `tools/scripts/release/engine/planner.service.ts`
- **Gate**: e2e
- **Decisions**: Expose deterministic PHP Composer alias qualification status and deferral reason in the release plan without network access.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts tools/scripts/package/composer-root-compatibility.spec.ts --bail`; prove prerequisite core release can proceed without a PHP alias and the later admitted worker candidate can qualify without an existing public alias."
  - "Run `bun run typecheck` and `bun run validate`; preserve old receipts/tags and explicit deferred PHP identity. Actual default PHP/npm rendering must pass with clean caches and no engine override before public qualification."
  - "Run `bun test tools/scripts/release/engine/tests/engine.spec.ts tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts tools/scripts/package/php-default-render-proof.spec.ts --bail`; prove project-only changes do not bump PHP or emit an alias, exact public verification precedes wrong-version cleanup, and unqualified verification occurs only after cleanup."

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts tools/scripts/package/composer-root-compatibility.spec.ts --bail`; prove prerequisite core release can proceed without a PHP alias and the later admitted worker candidate can qualify without an existing public alias.
- Run `bun run typecheck` and `bun run validate`; preserve old receipts/tags and explicit deferred PHP identity. Actual default PHP/npm rendering must pass with clean caches and no engine override before public qualification.
- Run `bun test tools/scripts/release/engine/tests/engine.spec.ts tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts tools/scripts/package/php-default-render-proof.spec.ts --bail`; prove project-only changes do not bump PHP or emit an alias, exact public verification precedes wrong-version cleanup, and unqualified verification occurs only after cleanup.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.1-sol","at":"2026-12-20T14:33:57.873Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.1-sol/x-d0d77f82-all/php-alias-default-render-qualification"}
