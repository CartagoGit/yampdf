---
id: x-a4e4071f
title: "Keep Ruby installation guidance and SDK publication evidence consistent"
kind: fix
status: review
type: proposal
track: docs
date: 2027-01-02
delendai-version: 0.6.3
createdAt: 2027-01-02T03:43:08.098Z
---

# x-a4e4071f — Keep Ruby installation guidance and SDK publication evidence consistent

## goal

Direct Ruby users to the available gem and let the release registry own publication status for all SDKs.

## why

RubyGems and the release ledger confirm a published gem but its guide still describes a future first release. The support matrix also labels Ruby as a local candidate and carries development-only distribution stages for other published SDKs.

## non-goals

- Do not change minimum runtime requirements, support tiers, release versions or registry contents.

## slices

- global_gate: none

### S1 — Use the verified distribution catalog for SDK availability
- **Status**: review
- **DependsOn**: [x-a3c25772]
- **Files**: `product/yampdf/bindings/ruby/README.md`, `docs/planning/support-matrix.json`, `tools/scripts/docs/sdk-directory.spec.ts`, `apps/docs/src/data/distribution.service.ts`
- **Gate**: type
- **Decisions**: Keep measured support data in the matrix. Remove duplicate lifecycle fields and reference the verified directory. Verify the published gem from a clean offline consumer.
- acceptance:
  - "Run `bun test tools/scripts/docs/sdk-directory.spec.ts` and check published SDKs are free of obsolete local-candidate claims, with a working RubyGems link. Run `bun run typecheck` after removing the unused site type field."
  - "Run `bun run validate` and verify the checksum of the public Ruby gem and page counts from the guide example using the offline toolbox."
- shipped-in: `45d429b6f25c`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/docs/sdk-directory.spec.ts` and check published SDKs are free of obsolete local-candidate claims, with a working RubyGems link. Run `bun run typecheck` after removing the unused site type field.
- Run `bun run validate` and verify the checksum of the public Ruby gem and page counts from the guide example using the offline toolbox.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":156217,"agent":"gpt-6.3-astra","at":"2027-01-02T03:43:20.783Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-a4e4071f-all/ruby-guide","wallMs":1843217}
