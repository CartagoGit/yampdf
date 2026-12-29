---
id: v-ddd83168
title: "Batch remote tag checks before atomic release publication"
kind: perf
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T15:28:49.087Z
---

# v-ddd83168 — Batch remote tag checks before atomic release publication

## goal

Inspect the complete planned project, component and resolver tag set in one remote round trip per preflight.

## why

Each tag currently opens a remote Git connection and parses the response independently even though the annotated release reader already validates advertisements. The PHP repair alone requires four tag checks.

## non-goals

- No changes to live main checks, release authorization, protected workflow checks, push atomicity or release note publication.

## slices

- global_gate: none

### S1 — Reuse one bounded annotated tag advertisement for each plan
- **Status**: pending
- **Files**: `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/release-publication.service.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`
- **Gate**: type
- **Decisions**: Preserve fresh reads on retries, local conflicts, lightweight and annotated semantics. Reuse the existing tag reader and reject malformed origin responses before writes.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release-notes.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/release-publication.spec.ts` to verify one tag advertisement, mixed creation and replay, and conflicts before writes."
  - "Run `bun run validate` and compare read-only checks on real tag plans."

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release-notes.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/release-publication.spec.ts` to verify one tag advertisement, mixed creation and replay, and conflicts before writes.
- Run `bun run validate` and compare read-only checks on real tag plans.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-29T15:29:00.214Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/v-ddd83168-all/batch-release-tag-preflight"}
