---
id: x-9142343b
title: "Expose the verified Ruby SDK and link its canonical package documentation"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T20:54:04.688Z
---

# x-9142343b — Expose the verified Ruby SDK and link its canonical package documentation

## goal

Include Ruby in the tagged alpha distribution matrix and expose its exact verified RubyGems receipt through the shared Downloads catalog. Point the next Ruby gem and packaged README at the language-specific Docs page.

## why

Ruby 0.1.3 is publicly installed and verified on two runtimes, but the release catalog still stages Ruby only. Its immutable README links generic documentation, so the exact public alpha documentation observer rejects it.

## non-goals

- Publishing any new Ruby version without its own owner authorization, replacing the immutable 0.1.3 gem, bypassing alpha evidence, or deploying Pages.

## slices

- global_gate: none

### S1 — Activate the Ruby distribution identity and fix the next gem documentation
- **Status**: review
- **Files**: `releases/components.json`, `product/yampdf/bindings/ruby/README.md`, `product/yampdf/bindings/ruby/yampdf.gemspec`, `libs/package-downloads/downloads.registry.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `tools/scripts/package/registry-publication-plan.script.ts`, `tools/scripts/package/registry-publication-plan.spec.ts`, `tools/scripts/validate/validate.script.ts`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Reuse the existing Ruby packaging descriptor, exact public receipt checks, and shared SDK Downloads routes. Limit publisher authority to its catalog-scoped exact bootstrap tag and retain the independent Ruby component version.
- acceptance:
  - "Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts tools/scripts/package/registry-publication-plan.spec.ts tools/scripts/package/public-distribution-matrix.spec.ts` with Ruby verified and a withheld nonmatching receipt."
  - "Run `bun run typecheck` and `bun run validate`. Confirm the Ruby README and gemspec identify the same language-specific Pages route."
- shipped-in: `c03aa646bef0`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test libs/package-downloads/tests/downloads-cli.spec.ts tools/scripts/package/registry-publication-plan.spec.ts tools/scripts/package/public-distribution-matrix.spec.ts` with Ruby verified and a withheld nonmatching receipt.
- Run `bun run typecheck` and `bun run validate`. Confirm the Ruby README and gemspec identify the same language-specific Pages route.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T20:54:17.118Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-9142343b-all/ruby-alpha-distribution-docs"}
