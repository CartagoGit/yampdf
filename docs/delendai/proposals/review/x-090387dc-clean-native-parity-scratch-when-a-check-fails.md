---
id: x-090387dc
title: "Clean native parity scratch when a check fails"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T14:55:15.368Z
---

# x-090387dc — Clean native parity scratch when a check fails

## goal

Ensure ordinary failures unwind the native parity commands and dispose of their generated test data.

## why

Engine, planner and PDF parity call process.exit inside a try/finally. A parity assertion can therefore leave a private engine home or generated PDFs in the repository cache.

## non-goals

- No removal of historical unmarked scratch, managed runtime caches, or active work. A hard process kill still needs conservative recovery.

## slices

- global_gate: none

### S1 — Unwind failed parity checks before exiting
- **Status**: review
- **Files**: `tools/scripts/rust/engine-parity.script.ts`, `tools/scripts/rust/planner-parity.script.ts`, `tools/scripts/rust/pdf-parity.script.ts`, `docs/repository-cache-lifecycle.md`
- **Gate**: type
- **Decisions**: Report parity failures by throwing so existing finally cleanup executes. Keep failure prefixes and nonzero status, and mark private parity workspaces using the shared helper that disposes after their subprocesses end. Do not remove historical or unverified interrupted data.
- acceptance:
  - "Run `bun tools/scripts/rust/engine-parity.script.ts --status-only` against a synthetic engine that fails after the temp home is created. Reproduce the baseline orphan and confirm the revised command exits nonzero and leaves no workspace. Also verify the actual native status contract in normal mode."
  - "Run `bun test tools/scripts/cache/repository-cache.spec.ts`, `bun run typecheck` and `bun run validate`."
- shipped-in: `d861b7b1337a`
- review-state: in_review
- review-implementer: gpt-6.3-astra
- criterion-evidence: 2 pass tools/scripts/cache/repository-cache.spec.ts @dccc3b2

## acceptance

- Run `bun tools/scripts/rust/engine-parity.script.ts --status-only` against a synthetic engine that fails after the temp home is created. Reproduce the baseline orphan and confirm the revised command exits nonzero and leaves no workspace. Also verify the actual native status contract in normal mode.
- Run `bun test tools/scripts/cache/repository-cache.spec.ts`, `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T14:55:24.240Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-090387dc-all/parity-fixture-cleanup"}
