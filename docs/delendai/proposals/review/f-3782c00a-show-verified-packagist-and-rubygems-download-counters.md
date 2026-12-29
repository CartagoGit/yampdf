---
id: f-3782c00a
title: "Show verified Packagist and RubyGems download counters"
kind: feat
status: review
type: proposal
track: distribution
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T07:06:33.445Z
---

# f-3782c00a — Show verified Packagist and RubyGems download counters

## goal

Collect official public cumulative statistics for the verified Composer package and Ruby gem and expose them in the existing offline CLI, Downloads app and Docs views.

## why

The live collector artifact 18121004782 only measures npm and GitHub. Packagist and RubyGems return public statistics for the existing verified packages. Provider observations were checked anonymously under the v0.58.0 checkpoint. Official contracts are documented at https://packagist.org/apidoc and https://guides.rubygems.org/rubygems-org-api/.

## non-goals

- Changing registry packages or versions, deploying Pages, fabricating daily history from cumulative counters, aggregating counts across registries or levels, or replacing existing statistics sources.

## slices

- global_gate: none

### S1 — Collect and present two real provider counters while preserving older snapshot readers
- **Status**: review
- **Files**: `libs/package-downloads/downloads.model.ts`, `libs/package-downloads/downloads.service.ts`, `libs/package-downloads/downloads-query.service.ts`, `libs/package-downloads/downloads-cli.service.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `tools/scripts/package/downloads-collect.script.ts`, `tools/scripts/package/downloads-collect.spec.ts`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Collect Packagist package totals and RubyGems package and verified exact-version totals through fixed anonymous HTTPS endpoints, reusing bounded requests and existing snapshot retention. Use cumulative observations with no inferred calendar days. Keep new counters in an optional schema-v1 registryCounters section so older readers still parse the unchanged observations collection. Current shared query projects both sections into the report consumed by CLI and app. Keep matched previous values stale during provider outages and never present stale or missing values as fresh or zero. Distinguish bilingual provider labels and expose official proof links.
- acceptance:
  - "Run `bun test tools/scripts/package/downloads-collect.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts`, `bun run typecheck` and `bun run validate`. Cover official identity, exact Ruby version isolation, valid zero, unavailable responses and last-good retention, cumulative counter decreases, legacy schema compatibility, source filtering and bilingual rendering."
  - "Run `bun tools/scripts/package/downloads-collect.script.ts --days 1 --output ABSOLUTE_CHECKPOINT_JSON` and inspect the captured provider provenance and counts through `bun run apps/runner/src/yampdf.script.ts downloads --snapshot ABSOLUTE_CHECKPOINT_JSON --json`. Keep publication and alpha gates untouched."
- shipped-in: `6bd6b98b187c`
- ledger: {"activeMs":677677,"agent":"gpt-6.2-sol","at":"2026-12-29T07:27:16.677Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-3782c00a-S1/show-verified-packagist-and-rubygems-download","wallMs":677677}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 fail tools/scripts/package/downloads-collect.spec.ts,libs/package-downloads/tests/downloads-cli.spec.ts,apps/docs/tests/downloads.spec.ts @445574e
- criterion-evidence: 1 pass tools/scripts/package/downloads-collect.spec.ts,libs/package-downloads/tests/downloads-cli.spec.ts,apps/docs/tests/downloads.spec.ts @d1728c7

## acceptance

- Run `bun test tools/scripts/package/downloads-collect.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts`, `bun run typecheck` and `bun run validate`. Cover official identity, exact Ruby version isolation, valid zero, unavailable responses and last-good retention, cumulative counter decreases, legacy schema compatibility, source filtering and bilingual rendering.
- Run `bun tools/scripts/package/downloads-collect.script.ts --days 1 --output ABSOLUTE_CHECKPOINT_JSON` and inspect the captured provider provenance and counts through `bun run apps/runner/src/yampdf.script.ts downloads --snapshot ABSOLUTE_CHECKPOINT_JSON --json`. Keep publication and alpha gates untouched.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T07:06:43.066Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-3782c00a-all/work"}
