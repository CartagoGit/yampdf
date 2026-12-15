---
id: f-dac3fb45
title: "support ordinary Packagist Composer installation from the monorepo root"
kind: feat
status: done
type: proposal
track: pdf
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T19:36:26.461Z
shipped-in:
  - "9db68e7bf758"
---

# f-dac3fb45 — support ordinary Packagist Composer installation from the monorepo root

## goal

Expose a minimal root composer.json for ordinary yampdf/yampdf Packagist installs while preserving the internal PHP binding package identity and component release metadata.

## why

Composer and Packagist inspect the repository root for ordinary project tags. The current PHP package lives under product/yampdf/bindings/php, so a root adapter is needed for `composer require yampdf/yampdf` without custom repositories.

## non-goals

- No Packagist registration or external publication
- No change to product/yampdf/bindings/php/composer.json identity or version
- No global source-archive filtering

## slices

- global_gate: none

### S1 — S1
- **Status**: done
- **Files**: `new:composer.json`, `docs/distribution.md`, `README.md`, `tools/scripts/package/composer-root-compatibility.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` validates ordinary root-tag resolution, PSR-4/files entrypoints, component identity separation, and full-repository archive footprint through a network-disabled Docker toolbox; `bun run validate` passes."
- criterion-evidence: 1 pass tools/scripts/package/composer-root-compatibility.spec.ts @ad5f2bd
- ledger: {"activeMs":405200,"agent":"gpt-5.6-luna","at":"2026-12-14T19:43:16.200Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/f-dac3fb45-all/composer-public-index","wallMs":405200}
- shipped-in: `9db68e7bf758`
- criterion-evidence: 1 pass tools/scripts/package/composer-root-compatibility.spec.ts @ad5f2bd
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/package/composer-root-compatibility.spec.ts @ad5f2bd
- criterion-evidence: 1 pass tools/scripts/package/composer-root-compatibility.spec.ts @ad5f2bd
- review-log: approved by mai-code-2-flash — verified at 9db68e7bf758, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Ran exactly as declared in the g72 review worktree at the tree containing delivery 9db68e7bf758 + 55dca6d3889d (both ancestors of HEAD): exit 0, 1 pass, 0 fail… — Delivery verified: the monorepo root gains an ordinary Packagist/Composer installable adapter (new composer.json, name yampdf/yampdf, type library) documented in docs/distribution.md and README.md, with composer-root-compatibility.spec.ts proving root-tag resolution, PSR-4/files entrypoints, component identity separation and full-repository archive footprint through the network-disabled toolbox — the second commit (55dca6d3889d) adjusts the spec to verify the actual root adapter. All gates exited 0 on first attempt. A failure in files the slice did not touch would not be the slice's; none occurred.

## acceptance

- `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` validates ordinary root-tag resolution, PSR-4/files entrypoints, component identity separation, and full-repository archive footprint through a network-disabled Docker toolbox; `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T19:36:31.127Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/f-dac3fb45-all/composer-public-index"}
