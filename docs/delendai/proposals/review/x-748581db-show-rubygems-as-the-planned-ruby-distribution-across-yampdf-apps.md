---
id: x-748581db
title: "Show RubyGems as the planned Ruby distribution across YamPdf apps"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T01:11:17.756Z
---

# x-748581db — Show RubyGems as the planned Ruby distribution across YamPdf apps

## goal

Project the staged Ruby package and provider from the release catalog into Docs, Downloads and the CLI without exposing an unverified installation command.

## why

Ruby has a qualified first gem and an explicit staged provider, but Docs currently labels the component local-only and Downloads lacks its planned provider identity.

## non-goals

- Do not enable registry writes or claim a public Ruby package or download count.

## slices

- global_gate: none

### S1 — Read staged package identity from the release catalog
- **Status**: review
- **Files**: `libs/package-downloads/downloads.model.ts`, `libs/package-downloads/downloads.registry.ts`, `apps/docs/tests/distribution.spec.ts`, `apps/docs/tests/site-build.spec.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the staged publisher catalog for the planned provider and package manifest. Keep provider URL and install commands unavailable until the registry is configured and a valid publication receipt exists.
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Scenario: The English and Spanish distribution views report RubyGems as planned, display the Ruby component version, and omit public installation commands for the private gem."
- shipped-in: `f0ec0f4dd70a`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Scenario: The English and Spanish distribution views report RubyGems as planned, display the Ruby component version, and omit public installation commands for the private gem.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":281203,"agent":"gpt-6.2-sol","at":"2026-12-28T01:11:23.712Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-748581db-all/staged-ruby-distribution","wallMs":1549000}
