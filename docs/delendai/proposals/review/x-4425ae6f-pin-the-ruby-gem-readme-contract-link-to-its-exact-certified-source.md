---
id: x-4425ae6f
title: "Pin the Ruby gem README contract link to its exact certified source"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T01:04:53.431Z
---

# x-4425ae6f — Pin the Ruby gem README contract link to its exact certified source

## goal

Keep the README usable in RubyGems without relying on the monorepo directory layout and prove its contents from the exact unpacked gem.

## why

The verified 0.1.0 candidate contains a relative link from the installed README to a neutral contract file outside the gem. Its published README needs an immutable source link.

## non-goals

- Do not publish to RubyGems or enable its staged publisher.

## slices

- global_gate: none

### S1 — Use the admitted source SHA for Ruby contract documentation
- **Status**: review
- **Files**: `product/yampdf/bindings/ruby/README.md`, `tools/scripts/package/ruby-registry-candidate.script.ts`, `tools/scripts/package/ruby-registry-candidate.spec.ts`
- **Gate**: type
- **Decisions**: Keep a public absolute contract URL in the source README. Pin it to the exact candidate commit at packaging time and verify the link and usage instructions from the built gem.
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Scenario: The qualified installed gem ships a Ruby README with correct install and import commands and a contract link to the exact source SHA."
- shipped-in: `aa3dd47e6819`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Scenario: The qualified installed gem ships a Ruby README with correct install and import commands and a contract link to the exact source SHA.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":148000,"agent":"gpt-6.2-sol","at":"2026-12-28T01:05:01.410Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-4425ae6f-all/ruby-registry-documentation","wallMs":1863000}
