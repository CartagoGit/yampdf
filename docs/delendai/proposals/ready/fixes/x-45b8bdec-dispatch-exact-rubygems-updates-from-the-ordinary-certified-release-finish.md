---
id: x-45b8bdec
title: "Dispatch exact RubyGems updates from the ordinary certified release finish"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T15:52:28.154Z
---

# x-45b8bdec — Dispatch exact RubyGems updates from the ordinary certified release finish

## goal

Dispatch the protected RubyGems workflow once for an independently changed, precisely authorized Ruby component on the certified main merge.

## why

The ordinary release finish dispatches several registries but skips Ruby, even when the owner has authorized an exact update. An automatic path must distinguish a rehearsal from a publishing attempt and must never replay a potentially submitted gem.

## non-goals

- Changing authorization policy, bootstrapping a first gem, dispatching historical recoveries, contacting a live registry or recording a receipt.

## slices

- global_gate: none

### S1 — Admit eligible Ruby updates through the existing registry dispatch controls
- **Status**: pending
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `.github/workflows/publish-rubygems.yml`, `tools/scripts/package/ruby-registry-admission.script.ts`, `tools/scripts/package/ruby-registry-admission.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Use the catalog at the exact workflow revision, the original Ruby promotion and the pinned worker. Preserve historical recovery, protect the expected workflow revision and archive digest, and withhold automatic retries after any matching publication attempt.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/package/ruby-registry-admission.spec.ts`. Verify a single matching dispatch after tagging, no dispatch when unchanged, missing or mismatched authorization, npm-only or previous attempt, and refusal of mismatched workflow and archive expectations."
  - "Run `git diff --check` and verify the release runbook documents the automatic dispatch limits."

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/package/ruby-registry-admission.spec.ts`. Verify a single matching dispatch after tagging, no dispatch when unchanged, missing or mismatched authorization, npm-only or previous attempt, and refusal of mismatched workflow and archive expectations.
- Run `git diff --check` and verify the release runbook documents the automatic dispatch limits.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-29T15:52:41.065Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-45b8bdec-all/ruby-finish-dispatch"}
