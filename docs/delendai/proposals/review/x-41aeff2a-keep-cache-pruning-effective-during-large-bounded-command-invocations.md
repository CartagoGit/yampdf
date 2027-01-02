---
id: x-41aeff2a
title: "Keep cache pruning effective during large bounded command invocations"
kind: fix
status: review
type: proposal
track: quality
date: 2027-01-02
delendai-version: 0.6.3
createdAt: 2027-01-02T02:36:31.189Z
---

# x-41aeff2a — Keep cache pruning effective during large bounded command invocations

## goal

Protect active Cargo targets without retaining every unrelated cache during a long review or build command.

## why

A local review process with an 85 KiB argument list exceeded the single 64 KiB procfs inspection bound, preserving every inactive target and failing seven cache tests.

## non-goals

- Keep the environment inspection limit and all ownership and locking safeguards. Never persist process arguments.

## slices

- global_gate: none

### S1 — Read long command records with bounded incremental storage
- **Status**: review
- **Files**: `libs/repository-cache/repository-cache.service.ts`, `tools/scripts/cache/repository-cache.spec.ts`, `docs/repository-cache-lifecycle.md`
- **Gate**: type
- **Decisions**: Read arguments up to 256 KiB with one sentinel byte. Keep small reads economical. Preserve all targets on uncertain snapshots. Test a real child with a late target argument and an oversized invocation.
- acceptance:
  - "Run `bun test tools/scripts/cache/repository-cache.spec.ts` on Linux. A late target stays protected while an idle sibling remains eligible. Oversized records preserve all entries. No private argument is included in inventory."
  - "Run `bun run typecheck` and `bun run validate`. Verify cleanup after both child processes exit."
- shipped-in: `e802235b25b3`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/cache/repository-cache.spec.ts` on Linux. A late target stays protected while an idle sibling remains eligible. Oversized records preserve all entries. No private argument is included in inventory.
- Run `bun run typecheck` and `bun run validate`. Verify cleanup after both child processes exit.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":229390,"agent":"gpt-6.3-astra","at":"2027-01-02T02:36:36.742Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-41aeff2a-all-G2/cache-argv","wallMs":4108000}
