---
id: x-13ac7170
title: "Reconcile Packagist release identity, production fingerprint and publication evidence"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T09:33:26.193Z
shipped-in:
  - "241536a4a210"
  - "9164e4b778b53aaa5daec8e6d45a607ffa81858d"
---

# x-13ac7170 — Reconcile Packagist release identity, production fingerprint and publication evidence

## goal

Make root Composer source provenance affect PHP releases and enable evidence-backed Packagist publication observations and projections without publishing to Packagist.

## why

Retired x-c9a28286 at 5e04a6ecd7abebd4559d10e1ff7217c083f2fbd9 proposed the missing Packagist evidence route. On develop df41288d90d1f6883ab6bd083149841037f719db, root composer.json declares yampdf/yampdf without a version and the nested PHP manifest carries 0.11.3 with a separate compatible core; releases/state.json records project v0.34.1 and PHP releasedVersion 0.11.3 but publishedVersion null. Only npm has a publication receipt. The previous f-dac3fb45 and x-057233de certified the root Composer adapter and local CI, while x-551018f9 prevents unverified install command claims. None records actual Packagist tag/reference evidence, and no current open proposal covers an anonymous reconciliation report. The official complete package observation API is documented at https://packagist.org/apidoc (GET package metadata may be cached); absence is an observation at a time, not a publication action. At b1704f9b, PHP productionInputs omits root composer.json; downloads.registry.ts:182 trusts an arbitrary PHP publishedVersion in the ledger. Retired 5e04a6ec contains a recorder, projection, and fingerprint changes, but incorrectly compares the independently adopted PHP worker with the project core version. PHP 0.12.0 adopts core 0.11.2, distinct from project core 0.14.1.

## non-goals

- This observer and recorder do not register, submit, update, delete or configure Packagist, access credentials, modify public release assets or dispatch publication. Certified repository indexing and separately authorized correction follow the narrow project-policy exception; no general registry permission is implied.
- The owner authorizes exact local recording only after actual verified independent PHP alias observation. Keep wrong public project numbers as immutable reservation evidence, never as PHP publishedVersion. Root production fingerprinting and independent version generation are supplied by x-06ad72c7; do not duplicate that implementation.
- Do not infer Packagist publication from a Git tag, archive, non-npm version string or local Composer fixture.

## slices

- global_gate: none

### S1 — Fingerprint the root Composer production adapter for PHP
- **Status**: retired
- **Retired**: Superseded without duplicate implementation: root Composer PHP production input shipped in x-06ad72c7 canonical 648143a7f5418dde1f681315db71212e0ce2ed89. Actual release plan selects PHP0.12.1 independently from worker0.11.2; current tests and exact delivery evidence are in .cache/tmp/php-independent-delivery.json. Original held regression test patch preserved in .cache/tmp/x13-s1-fingerprint-regression-preserved.patch. Retire the redundant S1 rather than claim a second delivery.
- **Files**: `releases/components.json`, `tools/scripts/release/engine/tests/fingerprint.spec.ts`
- **Gate**: type
- **Decisions**: Add root composer.json to PHP productionInputs through existing canonical production input registry; preserve nested component version ownership. Detect changed PSR-4/source adapter as PHP release change, reject unrelated documentation-only changes. Confirm the exact spec path or amend scope before implementation.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/fingerprint.spec.ts --bail` with root Composer change, unrelated root file and unchanged history fixtures; run `bun run typecheck` and `bun run validate`."
- review-state: in_review
- review-implementer: gpt-6.1-sol

### S2 — Reconcile Packagist package evidence against exact tagged PHP source without publication
- **Status**: done
- **Files**: `new:tools/scripts/release/engine/reconcile-packagist.script.ts`, `new:tools/scripts/release/engine/tests/reconcile-packagist.spec.ts`
- **Gate**: type
- **Decisions**: Reconcile canonical independent PHP numeric aliases; project versions are context, never Composer package versions. Use the existing exact annotated project release tag as context and its latest canonical PHP component tag as the package baseline. Require registry composerVersionAlias capability, explicit root Composer version equal to nested PHP version, annotated bare numeric alias and php/v component tag at the same certified main commit, and verified ancestry to the contextual project tag. Derive the component release project tag from its exact package manifest; do not require a carried PHP component to share a later contextual project commit. Compare the root adapter, nested PHP identity and admitted worker at component and contextual source, reusing phpCoreAdoptionAt/adoptedCoreVersionAtRelease; core0.11.2 remains valid independently of a project core outside PHP range. Require official source and dist references to equal the PHP alias/component commit, exact canonical repository and package identity, and Composer version_normalized evidence; no naive project-tag version substitution. Legacy unversioned root project tags cannot create an independent PHP publication receipt. Provide explicit read-only live observation plus pure injected-fixture reconciliation. Anonymous HTTPS GET only to the official complete package endpoint, fixed finite timeout, bounded body, no credentials or redirects. Retain response body digest, observation and HTTP cache timing, source URL, package numeric alias, component tag/version/commit, project context, component-release project identity and admitted worker. A bounded public inventory mode records all observed normalized versions and references separately from admissible publication evidence; preserve the pre-correction snapshot and monotonic known immutable reservations even after public soft-deletion. Distinguish absent/not-indexed, cached/stale/unavailable/malformed, identity/reference conflict and missing local release proof. No source, ledger, registry or release mutation.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/reconcile-packagist.spec.ts --bail` with tagged Git fixtures for distinct project/component versions, exact source and dist references, mismatch, missing package, stale/unavailable response, malformed metadata, unrelated tag, and repeated execution. Assert the release ledger and all product files are byte-identical before and after the command. Include the independently adopted 0.11.2 worker with a project core outside PHP range, proving valid exact source remains admissible."
  - "Run `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail`, `bun run typecheck` and `bun run validate`. An optional anonymous live observation is read-only and cannot record or publish anything; preserve any observed absence or unavailability explicitly."
- ledger: {"activeMs":274576,"agent":"gpt-6.1-sol","at":"2026-12-20T17:05:19.576Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.1-sol/x-13ac7170-S2-G2/packagist-qualified-carried-identity","wallMs":6707576}
- ledger: {"activeMs":1017256,"agent":"gpt-6.1-sol","at":"2026-12-20T14:54:25.256Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.1-sol/x-13ac7170-S2/packagist-independent-alias-evidence","wallMs":2066256}
- shipped-in: `241536a4a210`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: gpt-6.2-sol
- review-log: approved by gpt-6.2-sol — verified at 241536a4a210, validate exit 0 and tests 9/9 claimed, no recorded run cited; acceptance 2/2: (1) Reconciliation fixtures passed for carried independent PHP, worker core 0.11.2, annotated alias, exact source and dist, stale and malformed data, unavailable r… (2) Both root Composer compatibility tests, typecheck and validate passed in the review unit. Anonymous live P2 independently verified PHP 0.16.1 at c46c504f4eea9a… — Inspected the delivered source and targeted tests. Later P2 and shared worker parsing preserve the exact source, package, worker and ancestry checks. The public observation used only anonymous GET and produced no ledger change.

### S3 — Project only verified Packagist observations into publication state
- **Status**: done
- **Files**: `libs/package-downloads/downloads.registry.ts`, `releases/state.json`, `new:tools/scripts/release/engine/record-packagist.script.ts`, `new:tools/scripts/release/engine/tests/record-packagist.spec.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`
- **Gate**: type
- **Decisions**: Consume only S2 independently verified official Packagist evidence for the exact bare PHP numeric alias and its canonical php/v component commit. Never treat a project version or bare publishedVersion as PHP publication proof. Keep project context, component release project identity, numeric Composer alias, PHP component version and admitted worker distinct. The local recorder must freshly verify official observation and exact annotated tag/source provenance rather than trusting a supplied self-described receipt; fixture injection remains test-only. Stale input observations, wrong source/dist/version_normalized identities and forged JSON cannot advance current publication. Preserve verified historical receipts, npm behavior, GitHub evidence and the monotonic inventory of immutable public version reservations after soft-deletion. Project a simple Composer require command only from an exact matching verified PHP receipt; current release and package identity must agree. Add explicit schema/projection regression coverage to downloads-cli.spec.ts. The owner now explicitly authorizes actual anonymous verification and exact local publication-receipt recording for the corrected PHP alias; this observer/recorder performs no registry mutation or credential access. Correct the public sequence without a circular requirement: verify an exact-version public Composer constraint and default HTML first; separately authorized owner cleanup can then soft-delete only pre-observed wrong versions; finally verify fresh unqualified Composer resolution/default HTML. Until final default proof exists, do not project an unqualified Composer command as corrected/default-ready. Wrong project versions are reservation observations only and never PHP release receipts. Preserve deferred/missing alias status while default-render qualification is pending. No credential is currently configured; do not infer authorization to acquire one.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-packagist.spec.ts --bail` and fixture scenarios proving missing, conflicting, stale and forged observations cannot produce a current published status or registry install snippet; exact matching actual receipt yields project-version installation, independent component and worker identity. Preserve npm and GitHub archive evidence and verify local recording is idempotent and historical receipts survive."
  - "Run `bun test tools/scripts/release/engine/tests --bail`, `bun run typecheck` and `bun run validate`; no live registry operation is required to exercise tests."
- shipped-in: `5793c5b005ab`
- ledger: {"activeMs":512000,"agent":"gpt-6.1-sol","at":"2026-12-20T17:11:53.188Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.1-sol/x-13ac7170-S3/packagist-verified-publication-projection","wallMs":6726000}
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: gpt-6.2-sol
- review-log: approved by gpt-6.2-sol — verified at 9164e4b778b5, validate exit 0 and tests 332/332 claimed, no recorded run cited; acceptance 2/2: (1) The recorder and CLI projection fixtures reject absent, malformed, conflicting and stale evidence; exact PHP identity yields the independently versioned Compos… (2) Full Release Engine tests: 332 pass, zero failures. Typecheck and validate passed. The focused run including recorder, observer, Composer root and Downloads CL… — Inspected the delivered merge and checked the current downstream default-consumer guard. The independent package version and worker remain separate from the contextual project tag. All writes exercised by the tests were in isolated fixtures.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/reconcile-packagist.spec.ts --bail` with tagged Git fixtures for distinct project/component versions, exact source and dist references, mismatch, missing package, stale/unavailable response, malformed metadata, unrelated tag, and repeated execution. Assert the release ledger and all product files are byte-identical before and after the command. Include the independently adopted 0.11.2 worker with a project core outside PHP range, proving valid exact source remains admissible.
- Run `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail`, `bun run typecheck` and `bun run validate`. An optional anonymous live observation is read-only and cannot record or publish anything; preserve any observed absence or unavailability explicitly.
- Run `bun test tools/scripts/release/engine/tests/record-packagist.spec.ts --bail` and fixture scenarios proving missing, conflicting, stale and forged observations cannot produce a current published status or registry install snippet; exact matching actual receipt yields project-version installation, independent component and worker identity. Preserve npm and GitHub archive evidence and verify local recording is idempotent and historical receipts survive.
- Run `bun test tools/scripts/release/engine/tests --bail`, `bun run typecheck` and `bun run validate`; no live registry operation is required to exercise tests.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T09:33:49.046Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-13ac7170-all/work"}
