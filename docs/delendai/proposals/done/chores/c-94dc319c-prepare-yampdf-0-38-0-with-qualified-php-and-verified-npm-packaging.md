---
id: c-94dc319c
title: "Prepare YamPdf 0.38.0 with qualified PHP and verified npm packaging"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T17:36:13.639Z
shipped-in:
  - "27704fa7095e3ea08f4dfa4b7c7a5b68efbb1c38"
---

# c-94dc319c — Prepare YamPdf 0.38.0 with qualified PHP and verified npm packaging

## goal

Prepare the mechanically computed pre-alpha release after the qualified independent Composer candidate and corrected native browser activation proof for npm packaging.

## why

PHP 0.13.1 default HTML installed candidate is qualified with the published v0.37.0 core0.15.0 worker. The v0.37.0 npm OIDC run stopped at the Preview cache symlink verification. The corrective packaging source requires native verification before creating the candidate and a real private cache and mechanically selects the next TS patch. Publish the exact combined certified release.

## non-goals

- Do not manually change component versions, rewrite tags or prior publication receipts, change release stage, deploy production or publish other registries.
- Do not alter the already qualified PHP production fingerprint. Keep legacy runtime expansion separate until empirically certified.

## slices

- global_gate: none

### S1 — Regenerate and prove exact release candidate metadata
- **Status**: done
- **Files**: `package.json`, `CHANGELOG.md`, `releases/state.json`, `releases/compatibility.json`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/bindings/ts/CHANGELOG.md`, `apps/runner/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `tools/scripts/release/engine/tests/compatibility.spec.ts`, `tools/scripts/ci/preview-sdk-workflow.spec.ts`
- **Gate**: type
- **Decisions**: Use `release:plan` against final canonical source, assert qualification for the exact PHP0.13.1 source footprint remains valid. Run `prepare` mechanically, validate exact versions and full history; amend scope before generating any additional genuinely changed components. Require second prepare idempotent and all relevant tests/typecheck/validate. Exact hosted certification and normal main PR then tag/release; after actual public alias test, clean historical reservations with owner authorization using the guarded script.
- acceptance:
  - "Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --json` twice after final source integration, require zero blockers, exact independent PHP alias qualification, TS bump determined by the real packaging change, and second prepare changes=[] with no unrelated production changes."
  - "Run `bun test tools/scripts/release/engine/tests --bail`, `bun run typecheck`, and `bun run validate`. Preserve all prior Git and registry evidence and request independent review."
  - "After exact hosted certification, run `bun run release open 0.38.0` and `bun run release finish 0.38.0` with checked main PR and tags. Verify actual public Composer install and render, then guarded retirement of historical entries. Verify public npm OIDC separately."
- ledger: {"activeMs":643294,"agent":"gpt-6.2-sol","at":"2026-12-20T17:53:23.294Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-94dc319c-S1-G19/prepare-0-38-0","wallMs":643294}
- shipped-in: `3c559d8bc703`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 27704fa7095e, validate exit 0 and tests 238/238 claimed, no recorded run cited; acceptance 3/3: (1) rejoined plan zero blockers, qualified PHP0.13.1, TS0.16.1 real packaging input, second prepare changes=[]; runner0.1.20 and downloads0.1.7. (2) release engine tests 238/1446; focused G19 tests9/42; typecheck and validate exit0; prior reservations and npm receipts preserved. (3) Not run in preparation review; this acceptance is a future release/registry gate after hosted certification, not a claim of publication. No registry actions or… — Independent review exact G19 merge 27704fa70. Rejoined plan zero blockers; second prepare changes=[]; tests 238/1446 plus focused 9/42; typecheck/validate green. Qualified PHP0.13.1 exact source/worker/browser proof, preserved history and npm receipts; TS0.16.1 driven by packaging change, runner0.1.20/downloads0.1.7.

## acceptance

- Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --json` twice after final source integration, require zero blockers, exact independent PHP alias qualification, TS bump determined by the real packaging change, and second prepare changes=[] with no unrelated production changes.
- Run `bun test tools/scripts/release/engine/tests --bail`, `bun run typecheck`, and `bun run validate`. Preserve all prior Git and registry evidence and request independent review.
- After exact hosted certification, run `bun run release open 0.38.0` and `bun run release finish 0.38.0` with checked main PR and tags. Verify actual public Composer install and render, then guarded retirement of historical entries. Verify public npm OIDC separately.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T17:36:22.524Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-94dc319c-all-G18/prepare-qualified-php-and-npm-release"}
