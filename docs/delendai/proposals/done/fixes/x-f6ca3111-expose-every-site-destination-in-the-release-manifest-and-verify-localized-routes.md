---
id: x-f6ca3111
title: "Expose every site destination in the release manifest and verify localized routes"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T19:44:25.308Z
shipped-in:
  - "1745f828fdda9b3b7b2174fd24d6dbd8bef5a7cd"
---

# x-f6ca3111 — Expose every site destination in the release manifest and verify localized routes

## goal

Give Installation and Preview their own localized routes, version labels and release links without inventing independent SDK releases.

## why

The public v0.70.0 manifest has four keys although the site has a home and five app destinations. The Pages gate even requires that incomplete set, and SDK examples inherit the Preview label.

## non-goals

- Do not change any SDK versions, deploy an untagged site or remove historical release checks.

## slices

- global_gate: none

### S1 — Share one page-to-component mapping between Docs and the release gate
- **Status**: done
- **Files**: `new:apps/docs/src/data/app-components.json`, `apps/docs/src/data/app-versions.service.ts`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/tests/app-versions.spec.ts`, `.github/workflows/pages.yml`
- **Gate**: type
- **Decisions**: Keep the home at docs, associate distribution with docs and both editor and SDK examples with Preview. Validate every mapped component and route against the release source. Preserve validation for older tags without the mapping.
- acceptance:
  - "Run `bun test apps/docs/tests/app-versions.spec.ts` to check the full navigation, translated routes and actual footer links and versions in the generated site."
  - "Run `bun run typecheck` and `bun run validate`. Verify the Pages gate rejects an omitted page, wrong version or swapped route and supports the earlier four-entry manifests."
- shipped-in: `1745f828fdda`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 1745f828fdda, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 2/2: (1) Full spec passed: 5 tests, 248 expect calls. It builds 64 routes and verifies all locale footer links and app versions. (2) Typecheck and validate passed in the G100 gate receipt. Executed the workflow's jq validation expression against current valid, omitted-page, wrong-version, sw… — The generated site spec and exact Pages gate jq rule both passed focused checks, including invalid and legacy manifest cases.

## acceptance

- Run `bun test apps/docs/tests/app-versions.spec.ts` to check the full navigation, translated routes and actual footer links and versions in the generated site.
- Run `bun run typecheck` and `bun run validate`. Verify the Pages gate rejects an omitted page, wrong version or swapped route and supports the earlier four-entry manifests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":433194,"agent":"gpt-6.3-astra","at":"2026-12-30T19:44:34.158Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-f6ca3111-all/site-routes","wallMs":1997036}
