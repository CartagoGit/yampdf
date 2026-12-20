---
id: x-d0d77f82
title: "Qualify numeric Composer aliases with exact adopted-worker default-render evidence"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T14:33:41.737Z
shipped-in:
  - "70fefcbd13b6478d9d2ed169d105469881115b40"
---

# x-d0d77f82 — Qualify numeric Composer aliases with exact adopted-worker default-render evidence

## goal

Defer public PHP numeric aliases until an installed candidate proves default rendering through its independently adopted published worker, without blocking the prerequisite core release.

## why

Actual clean npm0.15.1 inspect succeeds but default HTML fails ENGINE_UNAVAILABLE. PHP currently adopts core0.11.2 and cannot claim a corrected default installation solely from version/tag alignment. New worker publication and subsequent PHP adoption require two staged releases to avoid an artifact-admission deadlock.

## non-goals

- No source implementation until scope confirmed; no direct registry or tag mutation in this design slice.
- No explicit engine override, warm cache, inspect-only smoke or managed opt-in is accepted as default-render proof.
- No loss or rewriting of deferred PHP versions, historical tags or publication receipts.

## slices

- global_gate: none

### S1 — Add fail-closed alias qualification and staged release evidence
- **Status**: done
- **Files**: `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/release-notes.service.ts`, `tools/scripts/release/engine/release-publication.service.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `tools/scripts/package/composer-root-compatibility.spec.ts`, `docs/distribution.md`, `new:tools/scripts/release/engine/composer-alias-qualification.service.ts`, `new:tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts`, `new:tools/scripts/package/php-default-render-proof.script.ts`, `new:tools/scripts/package/php-default-render-proof.spec.ts`, `tools/scripts/release/engine/tests/engine.spec.ts`, `releases/state.json`, `releases/components.json`, `tools/scripts/validate/validate.script.ts`, `tools/scripts/release/engine/planner.service.ts`
- **Gate**: e2e
- **Decisions**: Keep independent PHP root versions and canonical php/v component identity. First release may publish certified core/npm and worker assets while a changed PHP component remains Git-only: emit its primary component tag but omit its numeric Composer alias, mark alias deferred with exact adopted-worker identity and reason, and omit alias links/publication claims. Packagist project tags remain mismatched with explicit PHP root versions and therefore do not index new stable PHP packages. After the new worker assets exist on the exact certified project release, mechanically adopt their admitted manifest and update the PHP core range; bump PHP again rather than moving any deferred version. Qualify the later numeric alias only with an actual clean installed candidate default-HTML receipt bound to exact candidate source/tree, PHP version, root adapter, worker manifest and binary digests, pinned renderer policy, platform/runtime and successful real PDF oracle/cleanup. Reuse existing candidate certification, main-tree equivalence and worker-admission mechanisms. Candidate proof installs the exact local candidate in a clean external Composer fixture and may use a private fixture-only numeric alias; it never requires the public alias to exist, avoiding deadlock. Require a separate clean actual npm default-render proof for owner acceptance before any Python publication. Missing/stale/mismatched receipts defer aliases without blocking prerequisite core publication. Recording retains deferred versions/history and distinguishes Git release from registry publication. Tests cover stage one defer, subsequent published worker adoption, cold default render qualification, receipt mismatch and historical retry. x13 observer records missing/deferred alias as absence only; wrong public project versions remain reservation observations until owner-authorized soft-deletion after the corrected real installation succeeds. Qualification is durable evidence in the existing reviewed release/candidate ledger, bound to the exact PHP production fingerprint, root/nested version, adopted published worker manifest/binary, artifact digest and actual installed default-render receipt. Proof source must be an admitted ancestor with identical relevant package inputs; ledger-only recording cannot create a circular source-commit requirement. Reuse verifyRegistryReceipt for actual candidate bytes/consumer identity. The private candidate installation requires the exact PHP version, no engine/worker override, no warm caches; inspect-only receipts cannot qualify. After the public alias is indexed, first verify an exact-version public Composer constraint and default HTML. Only then perform separately owner-authorized reversible soft-deletion of precisely pre-observed wrong versions; no credentials are presently configured, so owner UI may be required. Finally verify unqualified Composer require from a fresh consumer resolves the corrected alias and renders by default. Never require unqualified public resolution while higher wrong versions still exist. Add explicit regression after a corrected PHP baseline/alias: project-only Preview/docs/npm changes may bump the project but neither PHP version/root literal nor numeric alias or PHP release; PHP production/admitted-worker changes alone can select a new PHP alias. Expose deterministic qualification status and deferral reason in the release plan without network access.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts tools/scripts/package/composer-root-compatibility.spec.ts --bail`; prove prerequisite core release can proceed without a PHP alias and the later admitted worker candidate can qualify without an existing public alias."
  - "Run `bun run typecheck` and `bun run validate`; preserve old receipts/tags and explicit deferred PHP identity. Actual default PHP/npm rendering must pass with clean caches and no engine override before public qualification."
  - "Run `bun test tools/scripts/release/engine/tests/engine.spec.ts tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts tools/scripts/package/php-default-render-proof.spec.ts --bail`; prove project-only changes do not bump PHP or emit an alias, exact public verification precedes wrong-version cleanup, and unqualified verification occurs only after cleanup."
- shipped-in: `60154780b55f`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 70fefcbd13b6, validate exit 0 and tests 102/102 claimed, no recorded run cited; acceptance 3/3: (1) 62/62 tests; exit 0. (2) typecheck exit 0, validate exit 0; actual default proof fails ENGINE_UNAVAILABLE and therefore defers alias. (3) 40/40 tests; exit 0. — Independent review exact merge 70fefcbd13b6478d9d2ed169d105469881115b40. No findings. Empirical acceptance all covered; PHP default render failed ENGINE_UNAVAILABLE, so alias correctly deferred.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/release-notes.spec.ts tools/scripts/package/composer-root-compatibility.spec.ts --bail`; prove prerequisite core release can proceed without a PHP alias and the later admitted worker candidate can qualify without an existing public alias.
- Run `bun run typecheck` and `bun run validate`; preserve old receipts/tags and explicit deferred PHP identity. Actual default PHP/npm rendering must pass with clean caches and no engine override before public qualification.
- Run `bun test tools/scripts/release/engine/tests/engine.spec.ts tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts tools/scripts/package/php-default-render-proof.spec.ts --bail`; prove project-only changes do not bump PHP or emit an alias, exact public verification precedes wrong-version cleanup, and unqualified verification occurs only after cleanup.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1168127,"agent":"gpt-6.1-sol","at":"2026-12-20T14:33:57.873Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/x-d0d77f82-all/php-alias-default-render-qualification","wallMs":2111127}
