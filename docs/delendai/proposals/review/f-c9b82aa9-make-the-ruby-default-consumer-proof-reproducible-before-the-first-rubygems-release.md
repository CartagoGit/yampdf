---
id: f-c9b82aa9
title: "Make the Ruby default consumer proof reproducible before the first RubyGems release"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T01:17:45.482Z
---

# f-c9b82aa9 — Make the Ruby default consumer proof reproducible before the first RubyGems release

## goal

Prove the exact Ruby gem from a private archive or RubyGems through ordinary installation, cold managed provisioning, disconnected warm reuse, and independent PDF validation.

## why

The first Ruby gem passed managed provisioning through an isolated experimental harness. Promote the proof to a maintained command so the exact public package can be qualified with the same checks after its first authorized release.

## non-goals

- Do not publish to RubyGems or declare a public receipt for a private gem.

## slices

- global_gate: none

### S1 — Add the exact Ruby installed consumer proof command
- **Status**: review
- **Files**: `new:tools/scripts/package/ruby-default-proof.script.ts`, `new:tools/scripts/package/ruby-default-proof.spec.ts`, `docs/distribution.md`, `.github/workflows/publish-rubygems.yml`, `tools/scripts/package/ruby-registry-candidate.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the Ruby toolbox, existing installed consumer scenarios and shared PDF assertions. Require the exact managed worker manifest, browser pin and expected gem digest. Separate private and registry modes in receipts. Clean the entire owned fixture after container shutdown.
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Scenario: The exact private gem runs cold and disconnected warm on the installed Ruby consumers, and the public proof path reports absence rather than recording publication for a missing package."
- shipped-in: `03c8ac632938`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Scenario: The exact private gem runs cold and disconnected warm on the installed Ruby consumers, and the public proof path reports absence rather than recording publication for a missing package.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":483000,"agent":"gpt-6.2-sol","at":"2026-12-28T01:17:52.051Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/f-c9b82aa9-all/ruby-installed-consumer-proof","wallMs":1335000}
