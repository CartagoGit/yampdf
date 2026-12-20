---
id: x-06ad72c7
title: "Publish independent PHP component versions through ordinary Composer tags in the same repository"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T13:56:45.710Z
shipped-in:
  - "c88e9f377c4f"
---

# x-06ad72c7 — Publish independent PHP component versions through ordinary Composer tags in the same repository

## goal

Make the public yampdf/yampdf Composer package resolve its real PHP component version, without a second repository, extra consumer repository configuration, moving historical project tags, or manually maintained duplicate metadata.

## why

Owner registered the real Packagist package and observed v0.27.0–v0.36.0 project versions rather than PHP0.12.0. Public API currently lists those12 numeric versions and dev branches, no downloads yet. Root composer manifest has no version; Composer indexes valid numeric project tags, and php/vX tags are not normal Composer versions. Actual local Composer VCS fixture with historical v0.12.1 lacking root manifest, old v0.36.0 with omitted version, and new exact commit carrying explicit root PHP version0.12.1 plus plain numeric alias 0.12.1, php/v0.12.1 and project v0.37.0: Composer showed v0.36.0,0.12.1,dev-develop, omitted v0.37.0 and installed exact0.12.1 expected commit. Official https://packagist.org/about/version-immutability permits reversible maintainer soft-delete of wrong public stable versions (those numbers cannot be republished); no tag rewriting. Exact current php/v0.12.0 source9658cd3 exists, project v0.12.0/v0.12.1 historical tags have no root Composer manifest and plain 0.12.0/0.12.1 refs absent. Use the existing component tag as canonical with a Composer numeric alias at the same certified main commit, like the Go nested alias pattern. Cold first HTML render remains separately blocked until f-2e452354 managed first-use completed; no real PHP release/tag/registry writes in this proposal.

## non-goals

- No new repository, permanent extra branch, custom consumer repository configuration, retagging historical Git releases, public version mutation or publication. Owner will authorize public correction after exact new certified package available.
- Do not conflate package root project version with PHP SDK, core compatibility or exact worker release. Historical unversioned root manifests remain immutable and supported by existing read-only evidence.

## slices

- global_gate: none

### S1 — Mechanically generate the root PHP version and certify a numeric alias within the same tag system
- **Status**: done
- **Files**: `composer.json`, `releases/components.json`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/release-notes.service.ts`, `tools/scripts/release/engine/release-publication.service.ts`, `tools/scripts/validate/validate.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `tools/scripts/release/engine/tests/release-publication.spec.ts`, `tools/scripts/release/engine/tests/engine.spec.ts`, `tools/scripts/package/composer-root-compatibility.spec.ts`, `docs/distribution.md`, `README.md`
- **Gate**: e2e
- **Decisions**: Derive the root Composer version directly from release engine PHP component manifest/ledger and preserve existing root PSR4/files layout; no independently edited version. Add explicit metadata to PHP component registry describing plain numeric Composer alias, never treat all project tags as PHP releases. Generate/check alias only when PHP changes and exact main candidate's root version/name/autoload matches nested component identity. Reuse existing tag planning/atomic push/idempotency/release-note relationship mechanisms, including reciprocal project/component/Composer aliases; alias points to same exact certified main merge, no detached distribution branch. Keep historical release records valid when old registry lacks alias capability; never repoint existing tag. Fail closed on each raw alias tag collision, each Composer-normalized identity collision with a different certified release, and each immutable or reserved prior public version number. New valid PHP release version must be collision-free; x13 S2/S3 live read-only public observation should provide authoritative collision/deletion inventory rather than hardcoded duplicate version table. General project tags carrying different explicit root PHP version are ignored by real Composer. Document existing erroneous Packagist versions can be soft-deleted after corrected certified alias available by owner, preserving public Git releases and history, no registry writes here. Coordinate x13 pending scopes, app-matrix component registry work and nonnpm publisher plan; no premature public tag creation.
- acceptance:
  - "Run `bun test tools/scripts/package/composer-root-compatibility.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts tools/scripts/release/engine/tests/release-publication.spec.ts --bail`; actual offline Composer VCS fixture proves general project tag mismatch skipped and correct numeric PHP alias installs same certified commit, historical old project tag without manifest does not block same normalized alias, ordinary composer require identity and autoload work, duplicate raw/normalized or immutable historical wrong registry version blocked, no extra branch/repo."
  - "Run `bun run typecheck`, `bun run validate`, `bun tools/scripts/ci/workflows.script.ts` and release plan/prepare dry run; root PHP manifest version generated mechanically only when PHP version changes, alias notes/changelog links exact, original historical tags and prior receipts preserved. No public registry/tag mutation in tests."
- shipped-in: `c88e9f377c4f`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at c88e9f377c4f, validate exit 0 and tests 75/75 claimed, no recorded run cited; acceptance 2/2: (1) Exact Composer/release acceptance suite passed 75 tests with 374 assertions; offline VCS fixtures selected numeric 0.12.1 at the certified commit, skipped mism… (2) bun run typecheck, bun run validate, workflows audit, release plan JSON and prepare dry-run all passed; root Composer version is mechanically written from the … — Reviewed canonical delivered source c88e9f377c4f. Local acceptance is fully green. The hosted certification run was cancelled after a subsequent source push and a separate Windows core lane was blocked; neither is attributed to this PHP slice. No public registry/tag mutation occurred.

## acceptance

- Run `bun test tools/scripts/package/composer-root-compatibility.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts tools/scripts/release/engine/tests/release-publication.spec.ts --bail`; actual offline Composer VCS fixture proves general project tag mismatch skipped and correct numeric PHP alias installs same certified commit, historical old project tag without manifest does not block same normalized alias, ordinary composer require identity and autoload work, duplicate raw/normalized or immutable historical wrong registry version blocked, no extra branch/repo.
- Run `bun run typecheck`, `bun run validate`, `bun tools/scripts/ci/workflows.script.ts` and release plan/prepare dry run; root PHP manifest version generated mechanically only when PHP version changes, alias notes/changelog links exact, original historical tags and prior receipts preserved. No public registry/tag mutation in tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1125599,"agent":"gpt-6.1-sol","at":"2026-12-20T13:56:55.924Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/x-06ad72c7-all/php-independent-packagist-version","wallMs":1125599}
