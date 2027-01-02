---
id: x-54801357
title: "Allow delayed NuGet indexing after a trusted submission"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T15:52:55.916Z
---

# x-54801357 — Allow delayed NuGet indexing after a trusted submission

## goal

Observe a signed public NuGet package through delayed indexing while keeping a single authorized upload and immediate success on first visibility.

## why

Run 52552537920 attempt 1 accepted YamPdf 0.2.13 at 15:42:10 UTC. Its five-minute observation window expired at 15:47:11 and the public package became visible around 15:51 UTC.

## non-goals

- No release, workflow dispatch, upload, credential, trust policy or ledger changes.

## slices

- global_gate: none

### S1 — Bound post-upload reads by elapsed time and expose the pending state
- **Status**: pending
- **Files**: `tools/scripts/package/nuget-publication.service.ts`, `tools/scripts/package/nuget-publication.script.ts`, `tools/scripts/package/nuget-publication.spec.ts`
- **Gate**: type
- **Decisions**: Allow fifteen minutes of read-only observation after submission, with immediate first check, short initial backoff, capped pauses and a maximum number of attempts. Report acceptance separately from public verification. Preserve historical timeout evidence and deny conflicts immediately.
- acceptance:
  - "Run `bun test tools/scripts/package/nuget-publication.spec.ts tools/scripts/release/engine/tests/record-nuget.spec.ts` to cover delayed indexing, early success, bounded missing and transient reads, single submission, conflict refusal and historical recovery."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check` in the isolated worktree."

## acceptance

- Run `bun test tools/scripts/package/nuget-publication.spec.ts tools/scripts/release/engine/tests/record-nuget.spec.ts` to cover delayed indexing, early success, bounded missing and transient reads, single submission, conflict refusal and historical recovery.
- Run `bun run typecheck`, `bun run validate` and `git diff --check` in the isolated worktree.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-29T15:53:08.117Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-54801357-all-G2/nuget-index-observation"}
