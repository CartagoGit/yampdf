---
id: x-f5b12be7
title: "Require Preview certification for standalone language artwork updates"
kind: fix
status: in-progress
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:44:12.116Z
---

# x-f5b12be7 — Require Preview certification for standalone language artwork updates

## goal

Keep the certification inventory, workflow triggers and release tests aligned with the new Preview language icon consumer.

## why

The original consumers were limited to three web sections. The shared studio now serves the same files from the native CLI as well.

## non-goals

- No change to the SDK or core versions and no publication.

## slices

- global_gate: none

### S1 — Require Preview certification for standalone language artwork updates
- **Status**: pending
- **Files**: `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/release/engine/tests/shared-style-fingerprint.spec.ts`, `.github/workflows/native-consumer.yml`
- **Gate**: type
- **Decisions**: Derive the Preview and Docs certification surfaces from component inputs. Exercise the isolated logo edit in the real planner and in the native-consumer path filter.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/shared-style-fingerprint.spec.ts tools/scripts/ci/certification.spec.ts`."
  - "Run `bun run typecheck` and `bun run validate`."

## acceptance

- Run `bun test tools/scripts/release/engine/tests/shared-style-fingerprint.spec.ts tools/scripts/ci/certification.spec.ts`.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-30T17:44:17.585Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-f5b12be7-all/language-logo-proof"}
