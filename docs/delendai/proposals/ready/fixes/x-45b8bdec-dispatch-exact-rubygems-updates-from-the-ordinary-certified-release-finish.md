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
- **Decisions**: Treat first authorization of the current Ruby component as its own release event. Keep package and workflow commits distinct. Refuse prior or ambiguous submission attempts across main releases and never bootstrap or retry automatically.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/package/ruby-registry-admission.spec.ts`. Verify a single matching dispatch after tagging, no dispatch when neither component nor grant changes, missing or mismatched authorization, npm-only or previous attempt, and refusal of mismatched workflow and archive expectations."
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts`. For a still-current independent version, verify that its first exact catalog grant is a release event. Require the original promotion, source and worker together with live certified main. Defer on ambiguous or matching attempts across workflow releases and on subsequent catalog replays."
  - "Run `git diff --check` and verify the release runbook documents the automatic dispatch limits."

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/package/ruby-registry-admission.spec.ts`. Verify a single matching dispatch after tagging, no dispatch when neither component nor grant changes, missing or mismatched authorization, npm-only or previous attempt, and refusal of mismatched workflow and archive expectations.
- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts`. For a still-current independent version, verify that its first exact catalog grant is a release event. Require the original promotion, source and worker together with live certified main. Defer on ambiguous or matching attempts across workflow releases and on subsequent catalog replays.
- Run `git diff --check` and verify the release runbook documents the automatic dispatch limits.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-29T15:52:41.065Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-45b8bdec-all/ruby-finish-dispatch"}
