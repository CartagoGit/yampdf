---
id: x-fa8d0880
title: "Tie PHP core adoption to its certified source-install worker"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T03:11:39.753Z
shipped-in:
  - "ea11f04857ca"
---

# x-fa8d0880 — Tie PHP core adoption to its certified source-install worker

## goal

Keep ordinary Composer installations operable across core releases and make the Release Engine record the actual adopted PHP core from the certified worker pinned in the source package.

## why

The buffered merge makes the next release plan adopt core 0.11.3 in PHP, whereas the embedded manifest identifies public v0.27.0 core 0.11.2. A real copied Composer installation fails with ENGINE_UNAVAILABLE when only the generated PHP version is advanced. Requiring a manifest bound to the same future Git merge would create a circular dependency.

## non-goals

- Change the Composer root package identity, require consumer configuration, publish to Packagist, or allow unverified worker bytes.
- Change adoption behavior for other packages without an equivalent certified worker requirement.

## slices

- global_gate: none

### S1 — Derive PHP adoption from an admitted immutable worker release
- **Status**: done
- **Files**: `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/compatibility.service.ts`, `tools/scripts/release/engine/compatibility.script.ts`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`, `new:tools/scripts/release/engine/php-worker-adoption.service.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`
- **Gate**: none
- **Decisions**: Preserve the exact certified PHP core pin while a newer core is prepared or released. Derive and record the per-component PHP adoption from the digest-verified source-install manifest whose tag and revision already identify a published Git release. A later source manifest update from that release advances PHP adoption in its own certified follow-up. Generated version constants, planner, compatibility and ledger agree throughout. Keep planned registry publication gated separately.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts --bail` to prove that advancing the core while keeping the admitted PHP pin preserves PHP core compatibility and avoids premature adoption."
  - "Run `bun test tools/scripts/release/engine/tests/release-notes.spec.ts --bail` to prove exact release recording retains and later advances the verified per-component PHP pin, and rejects unauthenticated or mismatched release inputs."
  - "Run `bun run validate` after preparing twice and check that PHP generated requirements, the canonical compatibility manifest and ledger agree byte for byte."
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @723d831
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/release-notes.spec.ts @723d831
- ledger: {"activeMs":1172825,"agent":"gpt-6-luna","at":"2026-12-15T04:01:06.825Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-fa8d0880-S1/derive-php-adoption-from-certified-worker","wallMs":1172825}
- shipped-in: `ea11f04857ca`
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @723d831
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/release-notes.spec.ts @723d831
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @723d831
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/release-notes.spec.ts @723d831
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @723d831
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/release-notes.spec.ts @723d831
- review-log: approved by mai-code-2-flash — verified at ea11f04857ca, validate exit 0 and tests 36/36 claimed, no recorded run cited; acceptance 3/3: (1) Ran it once in the review worktree at delivery ea11f04857ca: exit 0, 27 tests passed / 0 failed in 25.09s. I also read the delivered php-worker-adoption.servic… (2) Ran it once in the review worktree: exit 0, 9 tests passed / 0 failed in 6.88s. (3) Ran prepare (tools/scripts/release/engine/prepare.script.ts --json) twice in the review worktree: both runs exit 0 and the second produced a byte-identical tre… — delivery ea11f04857ca judged on its own tree; 27+9 release-engine tests green; prepare is byte-idempotent and validate passes with the PHP pin preserved

## acceptance

- Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts --bail` to prove that advancing the core while keeping the admitted PHP pin preserves PHP core compatibility and avoids premature adoption.
- Run `bun test tools/scripts/release/engine/tests/release-notes.spec.ts --bail` to prove exact release recording retains and later advances the verified per-component PHP pin, and rejects unauthenticated or mismatched release inputs.
- Run `bun run validate` after preparing twice and check that PHP generated requirements, the canonical compatibility manifest and ledger agree byte for byte.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T03:11:44.463Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-fa8d0880-all-G2/work"}
