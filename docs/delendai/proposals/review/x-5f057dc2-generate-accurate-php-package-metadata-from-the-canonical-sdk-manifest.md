---
id: x-5f057dc2
title: "Generate accurate PHP package metadata from the canonical SDK manifest"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T01:29:20.050Z
---

# x-5f057dc2 — Generate accurate PHP package metadata from the canonical SDK manifest

## goal

Ensure Packagist and Composer expose the actual PHP SDK metadata, requirements and documentation/source links while retaining the single YamPdf monorepo and independently versioned PHP package.

## why

Anonymous Packagist package API and GitHub repository API both report TypeScript as the repository language. Packagist Updater::updateGitHubInfo copies repository language, not per-package metadata (https://github.com/composer/packagist/blob/main/src/Package/Updater.php#L1232-L1244). The root Composer description is independently hardcoded as a monorepo binding rather than the canonical PHP manifest description. Root adapter generation updates only version, which lets package identity drift. Owner requires accurate language-specific package information and a single repository.

## non-goals

- No fake GitHub Linguist classification, separate mirror repository, unsupported Composer language field, changes to historical tags or registry archives, or manual registry metadata injection. Packagist-controlled repository language remains an externally observed field until the provider supports package-level override.

## slices

- global_gate: none

### S1 — Derive the root Composer adapter and metadata mechanically from the PHP package contract
- **Status**: review
- **Files**: `composer.json`, `product/yampdf/bindings/php/composer.json`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts`, `tools/scripts/validate/validate.script.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Give the PHP manifest an accurate concise product description, PHP/PDF keywords, canonical project docs and exact PHP SDK source/support links. Generate root Composer metadata from that single manifest, transform only relative autoload paths and version from release ledger, preserve Composer alias qualification and historical source compatibility. Validate root projection across ordinary release preparation; distinguish repository-language badge, actual package identity and supported runtime. Use valid Composer schema; do not falsify language statistics. Actual registry p2 0.14.0 has empty homepage/keywords and source link project tag v0.39.0; full Package API currently lists stale WIP dev branches and omits the p2 stable listing. Inspect safe repository indexing refresh and stale development entries separately from stable public version receipt; ordinary consumer p2 remains authoritative. Never manipulate GitHub language to fake the package field.
- acceptance:
  - "Run `bun run validate` and `bun test tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts`; require root and binding canonical metadata match after transformed paths and exact version, and earlier immutable releases still readable."
  - "Run `composer validate --strict` in the canonical toolbox and verify an exact certified new package via ordinary Composer public install. Observe Packagist API description, keywords, PHP minimum and links. Report externally derived language badge separately."
- shipped-in: `3c49382b8d6b`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run validate` and `bun test tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts`; require root and binding canonical metadata match after transformed paths and exact version, and earlier immutable releases still readable.
- Run `composer validate --strict` in the canonical toolbox and verify an exact certified new package via ordinary Composer public install. Observe Packagist API description, keywords, PHP minimum and links. Report externally derived language badge separately.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":148000,"agent":"gpt-6.2-sol","at":"2026-12-21T01:29:25.252Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-5f057dc2-all/composer-metadata","wallMs":148000}
