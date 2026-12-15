---
id: a-2900bbc5
title: "Choose a Composer install path for the single-repository PHP binding"
kind: audit
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T13:37:43.349Z
shipped-in:
  - "289191ed4dfe"
---

# a-2900bbc5 — Choose a Composer install path for the single-repository PHP binding

## goal

Document and prove how Symfony and Laravel consumers can install yampdf/yampdf from the single YamPdf repository while keeping the PHP source under product/yampdf and preserving exact component release provenance.

## why

The current manifest lives at product/yampdf/bindings/php/composer.json. Packagist's official monorepo guidance says Packagist.org does not install subdirectory packages because its VCS distributions use source-repository archives; Composer VCS packages and versions are rooted in repository metadata and version tags. The current verified Git release is v0.25.0 with PHP component tag php/v0.10.5 at the same commit, while the certified Composer candidate is a PHP-only ZIP at the component version and f-c2aa140c stages it into a static feed served from the same GitHub Pages site. This feed is the exact-artifact route but the consumer guide requires registering the repository once before composer require. The current policy allows worker assets and the verified npm tarball on GitHub Releases; it does not authorize attaching the PHP Composer package. Official references: https://blog.packagist.com/installing-composer-packages-from-monorepos/ ; https://packagist.org/about ; https://getcomposer.org/doc/05-repositories.md ; https://getcomposer.org/doc/02-libraries.md .

## non-goals

- Do not add a root composer.json, change release tags or component/project versioning, deploy GitHub Pages, publish to Packagist, or attach a PHP archive to a GitHub Release.
- Do not create a mirror repository or move PHP source out of product/yampdf.
- Preserve the current certified Composer feed and its one-time consumer repository configuration unless the owner explicitly changes the distribution policy.

## slices

- global_gate: none

### S1 — Prove Composer root, tag, and archive constraints offline
- **Status**: done
- **Files**: `docs/distribution.md`, `new:tools/scripts/package/composer-root-compatibility.spec.ts`
- **Gate**: type
- **Decisions**: Keep the f-c2aa140c certified PHP ZIP and same-repository static Composer feed as the viable route under current release policy. Evaluate a root-level Composer metadata shim only as a documented tradeoff: Packagist default discovery requires the repository-root manifest and returns whole-repository VCS archives; current project v0.25.0 and PHP component 0.10.5 are distinct versions, and the php/v0.10.5 tag is not a Composer SemVer tag. Composer repositories are root-package configuration, so a custom feed requires one-time registration in each consuming project. GitHub Release attachment scope does not include PHP packages. Keep all proof local with Composer and an isolated Git fixture; no Packagist or Pages requests. The fixture intentionally uses root v0.23.0 with prefixed php/v0.10.5 to isolate discovery semantics.
- acceptance:
  - "`bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` uses an isolated local Git repository and Composer to prove which manifest and SemVer tags are discovered for a root-package distribution, that the component-prefixed php/v tag does not supply the PHP component version, and that VCS archive installation includes repository-root files beyond the PHP SDK; the test makes no external requests."
  - "`bun test tools/scripts/package/composer-feed.spec.ts --bail` continues to prove the exact candidate ZIP bytes, component version metadata, checksum, conflict rejection, and no writes to a registry."
  - "`bun run validate` passes, and docs/distribution.md records the root-shim tradeoff, current same-repository feed setup for Symfony/Laravel, independent project/PHP version compatibility, and the existing GitHub Release asset restriction."
- criterion-evidence: 1 pass tools/scripts/package/composer-root-compatibility.spec.ts @684a742
- criterion-evidence: 2 pass tools/scripts/package/composer-feed.spec.ts @684a742
- ledger: {"activeMs":1532605,"agent":"gpt-5.6-luna","at":"2026-12-14T18:10:04.605Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/a-2900bbc5-S1/choose-a-composer-install-path-for-the-single","wallMs":2544605}
- shipped-in: `289191ed4dfe`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 pass tools/scripts/package/composer-root-compatibility.spec.ts @684a742
- criterion-evidence: 2 pass tools/scripts/package/composer-feed.spec.ts @684a742
- review-log: approved by deepseek-v4.1-flash — verified at 289191ed4dfe, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 3/3: (1) ran once in G13 with yampdf-toolbox on Docker network none: exit 0, 1 pass / 0 fail; the fixture tags v0.23.0 and php/v0.10.x, verifies root composer.json disc… (2) ran once: exit 0, 2 pass / 0 fail; it verifies exact archive copies and SHA-256/SHA-1 metadata, duplicate deduplication, conflicting certified versions, tamper… (3) bun run validate exit 0, validate: PASS; docs/distribution.md section PHP, Symfony and Laravel records root composer adapter tradeoffs, independent internal ph… — Gate is type. Executable evidence: Composer root spec 1/1, Composer feed spec 2/2, and validate PASS. Candidate commit 289191ed4dfe is a docs-only clarification at the exact candidate.
- review-attribution: gpt-5.6-luna from merge: land refs/heads/wip/implement/gpt-5.6-luna/a-2900bbc5-S1/choose-a-composer-install-path-for-the-single on develop (refs/heads/wip/implement/gpt-5.6-luna/a-2900bbc5-S1/choose-a-composer-install-path-for-the-single) (289191ed4dfecdeb853a148b8efaf868a2f0b8c2), opened by deepseek-v4.1-flash

## acceptance

- `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` uses an isolated local Git repository and Composer to prove which manifest and SemVer tags are discovered for a root-package distribution, that the component-prefixed php/v tag does not supply the PHP component version, and that VCS archive installation includes repository-root files beyond the PHP SDK; the test makes no external requests.
- `bun test tools/scripts/package/composer-feed.spec.ts --bail` continues to prove the exact candidate ZIP bytes, component version metadata, checksum, conflict rejection, and no writes to a registry.
- `bun run validate` passes, and docs/distribution.md records the root-shim tradeoff, current same-repository feed setup for Symfony/Laravel, independent project/PHP version compatibility, and the existing GitHub Release asset restriction.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T13:37:48.886Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/a-2900bbc5-all-G2/work"}
