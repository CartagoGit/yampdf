---
id: x-7dcfe62b
title: "Provision the Ruby rehearsal browser from the admitted source"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T02:29:18.633Z
---

# x-7dcfe62b — Provision the Ruby rehearsal browser from the admitted source

## goal

Run the Ruby registry rehearsal with the exact source browser pin and engine manager.

## why

The candidate builder verifies the managed browser relative to its own checkout. Provisioning only in the workflow checkout leaves the certified source without its engine manager and browser record.

## non-goals

- No change to the authorized publisher catalog, gem version or registry state.

## slices

- global_gate: none

### S1 — Use the admitted source for browser acquisition and verification
- **Status**: review
- **Files**: `.github/workflows/publish-rubygems.yml`, `tools/scripts/package/ruby-registry-candidate.spec.ts`
- **Gate**: type
- **Decisions**: Fetch and verify the browser from the same directory as the gem builder. Keep the current tooling checkout for the separate consumer proof, which already loads fixtures, runtime hashes and pins from the exact source revision.
- acceptance:
  - "Run `bun test tools/scripts/package/ruby-registry-candidate.spec.ts` and `bun run validate`."
  - "Run `gh workflow run publish-rubygems.yml --ref develop -f worker_tag=v0.45.0 -f component_tag=ruby/v0.1.0 -f promotion=90` after the correction lands and verify the exact hosted candidate."
- shipped-in: `a0c43a764bb3`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/package/ruby-registry-candidate.spec.ts` and `bun run validate`.
- Run `gh workflow run publish-rubygems.yml --ref develop -f worker_tag=v0.45.0 -f component_tag=ruby/v0.1.0 -f promotion=90` after the correction lands and verify the exact hosted candidate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":78000,"agent":"gpt-6.2-sol","at":"2026-12-28T02:29:24.195Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-7dcfe62b-all/certified-ruby-browser","wallMs":78000}
