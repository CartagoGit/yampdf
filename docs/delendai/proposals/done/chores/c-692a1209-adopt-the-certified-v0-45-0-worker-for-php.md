---
id: c-692a1209
title: "Adopt the certified v0.45.0 worker for PHP"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T22:30:06.706Z
shipped-in:
  - "00656a0dec9d"
---

# c-692a1209 — Adopt the certified v0.45.0 worker for PHP

## goal

Integrate the single verified PHP worker manifest needed to prepare the next independent Composer release.

## why

The provisional c-f381cb26 rehearsal proved an ordinary Composer install and real rendering with the v0.45.0 worker. Its package version and qualification are source bound and must be generated again by the certified release.

## non-goals

- Do not change PHP or project version metadata, changelogs, Composer aliases, or existing release receipts.
- Do not publish Git tags or registry packages.

## slices

- global_gate: none

### S1 — Verify and adopt the published worker manifest
- **Status**: done
- **Files**: `product/yampdf/bindings/php/src/worker-assets.json`, `product/yampdf/bindings/php/composer.json`, `composer.json`, `releases/compatibility.json`, `product/yampdf/bindings/php/src/VersionConstant.php`
- **Gate**: none
- **Decisions**: Keep the root Composer projection and generated runtime compatibility aligned with the verified embedded worker. A separate certified release owns independent version preparation and exact consumer qualification.
- acceptance:
  - "Run `bun run release:adopt-php-worker --tag=v0.45.0 --apply` and verify the applied manifest matches c-f381cb26 and the published asset digest."
  - "Regenerate and check the PHP core requirement, root Composer projection and compatibility facts with the exact admitted core. Keep the existing PHP and project versions."
  - "Run the PHP worker, Composer alias and metadata suites with `bun test tools/scripts/release/engine/tests/adopt-php-worker.spec.ts tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts tools/scripts/release/engine/tests/composer-metadata.spec.ts` and run `bun run validate`."
- shipped-in: `00656a0dec9d`
- ledger: {"activeMs":129276,"agent":"gpt-6.2-sol","at":"2026-12-27T22:36:01.276Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-692a1209-S1/php-certified-worker-adoption","wallMs":129276}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/adopt-php-worker.spec.ts,tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts,tools/scripts/release/engine/tests/composer-metadata.spec.ts @39f777f
- review-log: approved by gpt-6-luna — verified at 00656a0dec9d, validate exit 0 and tests 12/12 claimed, no recorded run cited; acceptance 3/3: (1) { "status": "unchanged", "current": { "coreVersion": "0.17.0", "releaseTag": "v0.45.0", "revision": "c862e0576b63af9409e3904d8f2c87fba92885e7" }, "target": { "… (2) PHP worker-assets, PHP Composer requirement, root Composer projection and releases/compatibility.json all consistently identify core 0.17.0 / >=0.17.0 <0.18.0.… (3) Focused PHP worker, Composer alias and metadata suites passed 12/12; yampdf validate (documents stage) ok README.md ok AGENTS.md ok CLAUDE.md ok .github/copilo… — Independent review found no blocking defect. The apply command is idempotent and verifies the exact published v0.45.0 worker manifest and asset checksums; existing versions and receipts are preserved.

## acceptance

- Run `bun run release:adopt-php-worker --tag=v0.45.0 --apply` and verify the applied manifest matches c-f381cb26 and the published asset digest.
- Regenerate and check the PHP core requirement, root Composer projection and compatibility facts with the exact admitted core. Keep the existing PHP and project versions.
- Run the PHP worker, Composer alias and metadata suites with `bun test tools/scripts/release/engine/tests/adopt-php-worker.spec.ts tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts tools/scripts/release/engine/tests/composer-metadata.spec.ts` and run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T22:30:16.971Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-692a1209-all-G5/php-certified-worker-adoption"}
