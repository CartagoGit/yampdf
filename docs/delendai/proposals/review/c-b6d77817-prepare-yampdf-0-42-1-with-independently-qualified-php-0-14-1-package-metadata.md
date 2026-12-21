---
id: c-b6d77817
title: "Prepare YamPdf 0.42.1 with independently qualified PHP 0.14.1 package metadata"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T01:48:45.412Z
---

# c-b6d77817 — Prepare YamPdf 0.42.1 with independently qualified PHP 0.14.1 package metadata

## goal

Prepare mechanically computed pre-alpha patch with independently versioned PHP metadata, qualify exact Composer alias via real installed default-render evidence and preserve immutable history.

## why

Canonical Composer metadata correction x-5f057dc2 and PHP runtime evidence x-008856f5 landed. Plan at 05985299 computes project 0.42.1, PHP 0.14.1 only, unchanged core 0.15.0. Numeric alias is deferred until a new exact installed default-render proof records the changed package fingerprint. Anonymous p2 currently lists only 0.14.0 and 0.13.1; no prior stable-version collision observed. Java0.3.3 run50707224925 candidate and private consumer passed but the accepted Portal deployment returned terminal FAILED; the bounded read-only diagnosis x-07d90906 must be on certified main too. No Java version change is intended until the exact validation error is observed.

## non-goals

- No manual version edits, release stage change, rewriting historical tags, late aliases for a deferred release, registry publication or unrelated core/SDK changes in this preparation.
- No claim that legacy runtime support extends to untested platforms or that actual public publication follows from private candidate proof.

## slices

- global_gate: none

### S1 — Prepare mechanical versions and qualify the exact PHP alias before the certified promotion
- **Status**: review
- **DependsOn**: [x-5f057dc2, x-008856f5, x-07d90906, c-33eecd05, c-826ce8cd, c-ddfebfde, c-11d06467, c-ecf14563]
- **Files**: `CHANGELOG.md`, `composer.json`, `package.json`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Recompute plan from the final authorized integration base rather than reuse observed version literals if other source lands. Apply prepare.script.ts to generate project and PHP versions, root Composer projection, changelogs, VersionConstant and compatibility. Ensure unchanged >=7.4 PHP floor, core range >=0.15.0 <0.16.0 and admitted v0.37.0 worker. Commit all generated source first in the isolated DelendAI unit. Produce actual cold default HTML proof with php-default-render-proof.script.ts --allow-downloads --record; checkpoint ledger; ensure proof source is ancestor with identical package fingerprint and typechecked projection. Replan must show qualified alias; prepare must be idempotent. Verify exact hosted CI plus PHP runtime matrix on the frozen candidate before promotion; preserve actual runtime lane receipts. After authorized promotion, verify exact numeric and primary tag and ordinary public Composer default installation separately; no publication is implied by candidate preparation. After validated promotion, dispatch the independent read-only diagnostic mode against original Java run 50707224925/1, never a new deployment for the failed exact version.
- acceptance:
  - "Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --json`; verify exact generated source, no unrelated version changes, independent PHP manifest and root metadata, and prior receipts preserved."
  - "Run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads --record` only from the committed, current candidate; commit evidence and replan as qualified; rerun prepare and assert clean/idempotent. Exact A5, text/qpdf, worker/browser digest and cleanup must pass."
  - "Run `bun run validate`, `bun run typecheck`, `bun test tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts tools/scripts/release/engine/tests/composer-metadata.spec.ts tools/scripts/package/composer-root-compatibility.spec.ts tools/scripts/package/php-default-render-proof.spec.ts tools/scripts/release/engine/tests/adopt-php-worker.spec.ts`; require independent review, frozen exact hosted certification and PHP runtime matrix evidence before promotion."
- ledger: {"activeMs":157668,"agent":"gpt-6.2-sol","at":"2026-12-21T01:53:13.668Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-b6d77817-S1/prepare-yampdf-0-42-1-with-independently","wallMs":157668}
- shipped-in: `4c98a5d457cb`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 3 pass tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts,tools/scripts/release/engine/tests/composer-metadata.spec.ts,tools/scripts/package/composer-root-compatibility.spec.ts,tools/scripts/package/php-default-render-proof.spec.ts,tools/scripts/release/engine/tests/adopt-php-worker.spec.ts @e5230a0

## acceptance

- Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --json`; verify exact generated source, no unrelated version changes, independent PHP manifest and root metadata, and prior receipts preserved.
- Run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads --record` only from the committed, current candidate; commit evidence and replan as qualified; rerun prepare and assert clean/idempotent. Exact A5, text/qpdf, worker/browser digest and cleanup must pass.
- Run `bun run validate`, `bun run typecheck`, `bun test tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts tools/scripts/release/engine/tests/composer-metadata.spec.ts tools/scripts/package/composer-root-compatibility.spec.ts tools/scripts/package/php-default-render-proof.spec.ts tools/scripts/release/engine/tests/adopt-php-worker.spec.ts`; require independent review, frozen exact hosted certification and PHP runtime matrix evidence before promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-21T01:48:50.496Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-b6d77817-all/work"}
