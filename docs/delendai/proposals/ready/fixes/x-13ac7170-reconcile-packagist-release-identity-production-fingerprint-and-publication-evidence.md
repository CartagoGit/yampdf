---
id: x-13ac7170
title: "Reconcile Packagist release identity, production fingerprint and publication evidence"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T09:33:26.193Z
---

# x-13ac7170 — Reconcile Packagist release identity, production fingerprint and publication evidence

## goal

Make root Composer source provenance affect PHP releases and enable evidence-backed Packagist publication observations and projections without publishing to Packagist.

## why

Retired x-c9a28286 at 5e04a6ecd7abebd4559d10e1ff7217c083f2fbd9 proposed the missing Packagist evidence route. On develop df41288d90d1f6883ab6bd083149841037f719db, root composer.json declares yampdf/yampdf without a version and the nested PHP manifest carries 0.11.3 with a separate compatible core; releases/state.json records project v0.34.1 and PHP releasedVersion 0.11.3 but publishedVersion null. Only npm has a publication receipt. The previous f-dac3fb45 and x-057233de certified the root Composer adapter and local CI, while x-551018f9 prevents unverified install command claims. None records actual Packagist tag/reference evidence, and no current open proposal covers an anonymous reconciliation report. The official complete package observation API is documented at https://packagist.org/apidoc (GET package metadata may be cached); absence is an observation at a time, not a publication action. At b1704f9b, PHP productionInputs omits root composer.json; downloads.registry.ts:182 trusts an arbitrary PHP publishedVersion in the ledger. Retired 5e04a6ec contains a recorder, projection, and fingerprint changes, but incorrectly compares the independently adopted PHP worker with the project core version. PHP 0.12.0 adopts core 0.11.2, distinct from project core 0.14.1.

## non-goals

- Do not register, submit, update, publish or configure Packagist, contact it with credentials, modify public release assets or dispatch publication.
- Keep the release state, publicationReceipts, downloads identity and component fingerprints unchanged; a separate authorized ledger-recording task would consume verified evidence if a public version is ever observed.
- Do not infer Packagist publication from a Git tag, archive, non-npm version string or local Composer fixture.

## slices

- global_gate: none

### S1 — Fingerprint the root Composer production adapter for PHP
- **Status**: pending
- **Files**: `releases/components.json`, `tools/scripts/release/engine/tests/fingerprint.spec.ts`
- **Gate**: type
- **Decisions**: Add root composer.json to PHP productionInputs through existing canonical production input registry; preserve nested component version ownership. Detect changed PSR-4/source adapter as PHP release change, reject unrelated documentation-only changes. Confirm the exact spec path or amend scope before implementation.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts --bail` with root Composer change, unrelated root file and unchanged history fixtures; run `bun run typecheck` and `bun run validate`."

### S2 — Reconcile Packagist package evidence against exact tagged PHP source without publication
- **Status**: pending
- **Files**: `new:tools/scripts/release/engine/reconcile-packagist.script.ts`, `new:tools/scripts/release/engine/tests/reconcile-packagist.spec.ts`
- **Gate**: type
- **Decisions**: Provide a read-only command for an explicit annotated project release tag available locally. Resolve its canonical commit, verify tag provenance and allowed release ancestry using existing release Git helpers, read the root Composer adapter and nested PHP metadata from that exact tree, and resolve the compatible tagged PHP component baseline separately. Use anonymous HTTPS GET to the official Packagist complete package endpoint only in explicit live mode, with a finite timeout, bounded response, redirect restrictions and no credentials. Distinguish exact observed project-version/source-reference match, not indexed at observation, conflicting package or reference, unavailable/malformed metadata and missing locally verified release evidence. Validate package identity, normalized project tag version, canonical repository and full source/dist commit references; retain observation time, response SHA-256, source URL, project tag and commit, installed PHP version/component tag and compatible core. Output JSON to stdout or a caller-owned evidence file only; do not write releases/state.json or claim a ledger publication. Test the pure reconciliation using injected fixtures with no registry calls. Reuse phpCoreAdoptionAt/adoptedCoreVersionAtRelease (php-worker-adoption.service.ts), exact worker manifest and compatibility evidence at the tag; the project core is an independent version. A distinct tagged PHP baseline must preserve its admitted worker and component identity.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/reconcile-packagist.spec.ts --bail` with tagged Git fixtures for distinct project/component versions, exact source and dist references, mismatch, missing package, stale/unavailable response, malformed metadata, unrelated tag, and repeated execution. Assert the release ledger and all product files are byte-identical before and after the command. Include the independently adopted 0.11.2 worker with a project core outside PHP range, proving valid exact source remains admissible."
  - "Run `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail`, `bun run typecheck` and `bun run validate`. An optional anonymous live observation is read-only and cannot record or publish anything; preserve any observed absence or unavailability explicitly."

### S3 — Project only verified Packagist observations into publication state
- **Status**: pending
- **Files**: `libs/package-downloads/downloads.registry.ts`, `releases/state.json`, `new:tools/scripts/release/engine/record-packagist.script.ts`, `new:tools/scripts/release/engine/tests/record-packagist.spec.ts`
- **Gate**: type
- **Decisions**: Reuse S2 exact verified observation and existing publication receipt schema where appropriate. Fail closed for bare PHP publishedVersion. Separate Packagist project tag version from PHP component version and admitted worker, preserve historical verified receipts and existing npm behavior. Only permit an explicit local record operation for actual confirmed official observation; no registration, push, publish or update to Packagist. Expand scope to schema/projection specs using official amendment if required.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-packagist.spec.ts --bail` and fixture scenarios proving missing, conflicting, stale and forged observations cannot produce a current published status or registry install snippet; exact matching actual receipt yields project-version installation, independent component and worker identity. Preserve npm and GitHub archive evidence and verify local recording is idempotent and historical receipts survive."
  - "Run `bun test tools/scripts/release/engine/tests --bail`, `bun run typecheck` and `bun run validate`; no live registry operation is required to exercise tests."

## acceptance

- Run `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts --bail` with root Composer change, unrelated root file and unchanged history fixtures; run `bun run typecheck` and `bun run validate`.
- Run `bun test tools/scripts/release/engine/tests/reconcile-packagist.spec.ts --bail` with tagged Git fixtures for distinct project/component versions, exact source and dist references, mismatch, missing package, stale/unavailable response, malformed metadata, unrelated tag, and repeated execution. Assert the release ledger and all product files are byte-identical before and after the command. Include the independently adopted 0.11.2 worker with a project core outside PHP range, proving valid exact source remains admissible.
- Run `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail`, `bun run typecheck` and `bun run validate`. An optional anonymous live observation is read-only and cannot record or publish anything; preserve any observed absence or unavailability explicitly.
- Run `bun test tools/scripts/release/engine/tests/record-packagist.spec.ts --bail` and fixture scenarios proving missing, conflicting, stale and forged observations cannot produce a current published status or registry install snippet; exact matching actual receipt yields project-version installation, independent component and worker identity. Preserve npm and GitHub archive evidence and verify local recording is idempotent and historical receipts survive.
- Run `bun test tools/scripts/release/engine/tests --bail`, `bun run typecheck` and `bun run validate`; no live registry operation is required to exercise tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T09:33:49.046Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-13ac7170-all/work"}
