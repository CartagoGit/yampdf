---
id: x-359df112
title: "Prepare exact RubyGems updates after the first certified publication"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T15:00:43.887Z
---

# x-359df112 — Prepare exact RubyGems updates after the first certified publication

## goal

Allow the guarded Ruby publication and public receipt pipeline to handle an explicitly approved independent version after the first bootstrap package.

## why

Ruby v0.1.4 has a verified private bundle for PR 102, but the currently certified publisher and recorder only accept the first 0.1.3 bootstrap. Future approved updates would still be refused even if the package became available.

## non-goals

- No policy or catalog authorization changes, credential or workflow dispatch, registry mutation, or public claim for 0.1.4.

## slices

- global_gate: none

### S1 — Bind Ruby updates to an exact catalog entry and preserve immutable public receipts
- **Status**: pending
- **Files**: `new:tools/scripts/package/ruby-publication-scope.service.ts`, `tools/scripts/package/ruby-registry-admission.script.ts`, `tools/scripts/package/ruby-registry-admission.spec.ts`, `tools/scripts/release/engine/record-rubygems.script.ts`, `tools/scripts/release/engine/tests/record-rubygems.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Require an explicitly enumerated update in the certified catalog and preserve the original first-upload proof. Reuse the published workflow and scope validation for the recorder. Distinguish the canonical component version from the gem spelling and keep every prior exact receipt. Treat a missing update policy entry as a hard refusal.
- acceptance:
  - "Run `bun test tools/scripts/package/ruby-registry-admission.spec.ts tools/scripts/release/engine/tests/record-rubygems.spec.ts`. Check matching and mismatched catalog identities, missing permission, first-upload compatibility, exact updated public proof, and ledger history and monotonicity."
  - "Run `bun run typecheck` and `bun run validate`. Check the real current catalog still refuses the exact 0.1.4 scope in a read-only replay."

## acceptance

- Run `bun test tools/scripts/package/ruby-registry-admission.spec.ts tools/scripts/release/engine/tests/record-rubygems.spec.ts`. Check matching and mismatched catalog identities, missing permission, first-upload compatibility, exact updated public proof, and ledger history and monotonicity.
- Run `bun run typecheck` and `bun run validate`. Check the real current catalog still refuses the exact 0.1.4 scope in a read-only replay.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T15:00:50.900Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-359df112-all/ruby-exact-subsequent-publication"}
