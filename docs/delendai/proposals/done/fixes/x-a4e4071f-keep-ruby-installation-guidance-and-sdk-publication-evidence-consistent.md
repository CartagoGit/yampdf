---
id: x-a4e4071f
title: "Keep Ruby installation guidance and SDK publication evidence consistent"
kind: fix
status: done
type: proposal
track: docs
date: 2027-01-02
delendai-version: 0.6.3
createdAt: 2027-01-02T03:43:08.098Z
shipped-in:
  - "a44f318003b76c185c4d39adc118b217ef62b014"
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
- **Status**: done
- **DependsOn**: [x-a3c25772]
- **Files**: `product/yampdf/bindings/ruby/README.md`, `docs/planning/support-matrix.json`, `tools/scripts/docs/sdk-directory.spec.ts`, `apps/docs/src/data/distribution.service.ts`
- **Gate**: type
- **Decisions**: Keep measured support data in the matrix. Remove duplicate lifecycle fields and reference the verified directory. Verify the published gem from a clean offline consumer.
- acceptance:
  - "Run `bun test tools/scripts/docs/sdk-directory.spec.ts` and check published SDKs are free of obsolete local-candidate claims, with a working RubyGems link. Run `bun run typecheck` after removing the unused site type field."
  - "Run `bun run validate` and verify the checksum of the public Ruby gem and page counts from the guide example using the offline toolbox."
- shipped-in: `45d429b6f25c`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at a44f318003b7, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 2/2: (1) SDK directory test passed 4/4 with 42 assertions; RubyGems link was checked and obsolete Ruby local-candidate fields were removed; typecheck exited 0. (2) Validate passed; public gem sha256 74bd6da2e60cad77a9addb85af9f06fcd24a18c71ce32c7cab43cc7bd16041f8; offline guide pages checked at 1, 3, and 4. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: 4 SDK directory checks with 42 assertions, public RubyGems SHA and offline installed guide at 1/3/4 pages. Types and validate passed.

## acceptance

- Run `bun test tools/scripts/docs/sdk-directory.spec.ts` and check published SDKs are free of obsolete local-candidate claims, with a working RubyGems link. Run `bun run typecheck` after removing the unused site type field.
- Run `bun run validate` and verify the checksum of the public Ruby gem and page counts from the guide example using the offline toolbox.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":156217,"agent":"gpt-6.3-astra","at":"2027-01-02T03:43:20.783Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-a4e4071f-all/ruby-guide","wallMs":1843217}
