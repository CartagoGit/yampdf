---
id: x-436fc591
title: "Report intentionally deferred Composer resolver tags in the publication plan"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T19:51:19.190Z
---

# x-436fc591 — Report intentionally deferred Composer resolver tags in the publication plan

## goal

Show a prepared PHP binding with an intentionally deferred Packagist alias as pending in the read-only publisher plan.

## why

PHP 0.15.0 has a qualified private candidate at v0.43.0, whose exact annotated project tag explicitly deferred Composer and Go aliases. The current planner throws as if a certified Composer alias were missing unexpectedly, so the owner cannot introspect the PHP channel and the publisher plan tests fail on the live ledger.

## non-goals

- No tag creation, GitHub Release changes, Packagist writes or changes to publisher admission.
- No relaxation for missing aliases on releases without an exact explicit deferral.

## slices

- global_gate: none

### S1 — Recognize the exact PHP source project tag deferral
- **Status**: review
- **Files**: `tools/scripts/package/registry-publication-plan.script.ts`
- **Gate**: none
- **Decisions**: For a qualified PHP release with an absent numeric alias, consult the exact source's annotated project release scope. Return the normal pending plan when the release explicitly deferred aliases. Verify alias identity and fail on conflicting tags or ledger evidence as before. Derive the project tag from the released source manifest, not the current project version.
- acceptance:
  - "Run `bun test tools/scripts/package/registry-publication-plan.spec.ts` on the recorded v0.44.0 ledger carrying PHP 0.15.0."
  - "Run `bun run release:publisher-plan --component=php --dry-run` and check PHP 0.15.0 is a qualified candidate without a public Composer version. Run `bun run validate`."
- shipped-in: `d25a536520e3`
- ledger: {"activeMs":81349,"agent":"gpt-6.2-sol","at":"2026-12-27T20:14:04.349Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-436fc591-S1/report-intentionally-deferred-composer-resolver","wallMs":81349}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/registry-publication-plan.spec.ts @ea82fd1

## acceptance

- Run `bun test tools/scripts/package/registry-publication-plan.spec.ts` on the recorded v0.44.0 ledger carrying PHP 0.15.0.
- Run `bun run release:publisher-plan --component=php --dry-run` and check PHP 0.15.0 is a qualified candidate without a public Composer version. Run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T19:51:29.000Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-436fc591-all/work"}
