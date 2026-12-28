---
id: c-fe420138
title: "Prepare the next certified pre-alpha release with Ruby SDK documentation"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T21:07:37.374Z
---

# c-fe420138 — Prepare the next certified pre-alpha release with Ruby SDK documentation

## goal

Generate the project patch and independent Ruby and Downloads component versions so the corrected Ruby gem and SDK Docs build can be certified.

## why

The first verified RubyGems publication 0.1.3 has public installation and provenance evidence. Its immutable README lacks the Ruby-specific Pages URL required by alpha admission. x-9142343b activates the catalog and fixes the next package links.

## non-goals

- Authorizing a RubyGems upload beyond the completed 0.1.3 bootstrap, deploying Pages, changing the project lifecycle or modifying historical releases.

## slices

- global_gate: none

### S1 — Generate only the engine-selected pre-alpha patch
- **Status**: review
- **DependsOn**: [x-9142343b]
- **Files**: `package.json`, `CHANGELOG.md`, `releases/state.json`, `releases/compatibility.json`, `product/yampdf/bindings/ruby/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Use the deterministic Release Engine; preserve existing published versions and receipt bytes. Verify the release scope before promoting.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, compare the generated release diff, and run `bun run validate`."
  - "Run `git diff --stat` and inspect the release engine output to verify pre-alpha and the project, Ruby and Downloads bumps."
- shipped-in: `cfaaf4c46317`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T21:13:28.883Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-fe420138-S1/prepare-the-next-certified-pre-alpha-release"}

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, compare the generated release diff, and run `bun run validate`.
- Run `git diff --stat` and inspect the release engine output to verify pre-alpha and the project, Ruby and Downloads bumps.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T21:07:44.101Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-fe420138-all/prepare-0551-ruby-docs"}
