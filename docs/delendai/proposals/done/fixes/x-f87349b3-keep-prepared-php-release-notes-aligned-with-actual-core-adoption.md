---
id: x-f87349b3
title: "Keep prepared PHP release notes aligned with actual core adoption"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T04:12:08.330Z
shipped-in:
  - "4db8953f97c82054e2aee58edc30e7ae33b1f282"
---

# x-f87349b3 — Keep prepared PHP release notes aligned with actual core adoption

## goal

Generate PHP release notes and compatibility assertions from the PHP binding's exact adopted core, and describe a core update only when its certified source manifest changes the adopted version.

## why

During the 0.29.0 pre-alpha prepare, core advances to 0.11.3 while PHP 0.10.7 intentionally remains pinned to the certified 0.11.2 worker. The generated compatibility manifest and PHP runtime correctly retain 0.11.2, but the generic compatibility test expects every binding to match the new project core and the generated PHP changelog falsely claims an update to 0.11.3.

## non-goals

- Do not alter the already-landed x-fa8d0880 planner, manifest admission, or runtime worker verification.
- Do not prepare or publish a release in the shared checkout, edit generated changelogs by hand, or change any registry state outside synthetic prepared-candidate fixtures.

## slices

- global_gate: none

### S1 — Derive PHP changelog updates from per-release adoption
- **Status**: done
- **Files**: `tools/scripts/release/engine/changelog_files.service.ts`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/tests/compatibility.spec.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`
- **Gate**: none
- **Decisions**: Use the exact adopted core already carried by each release plan and its prior PHP baseline. Preserve existing behavior for bindings without independent worker adoption. A PHP changelog says it updated core only when the new certified manifest changes the PHP component's previous adopted core.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/compatibility.spec.ts --bail` to verify generated PHP core compatibility against its per-component adoption and recorded state, not the current project core unconditionally."
  - "Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts --bail` with the actual Release Engine prepare script in an isolated PHP candidate: prove repeated preparation is byte-idempotent; PHP 0.10.7 keeps its generated constant, compatibility manifest and ledger pin at 0.11.2 while project core is 0.11.3 and its generated changelog makes no false 0.11.3 update claim; then prove a later certified manifest adoption of 0.11.3 generates that exact update."
  - "Run `bun run validate` after the prepared-candidate regression to verify the generated compatibility manifest and PHP version constant remain aligned."
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/compatibility.spec.ts @b20139d
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/baseline.spec.ts @b20139d
- ledger: {"activeMs":2338467,"agent":"gpt-6-luna","at":"2026-12-15T04:59:10.467Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-f87349b3-S1/keep-prepared-php-release-notes-aligned-with","wallMs":2338467}
- shipped-in: `fed9678649ea`
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/compatibility.spec.ts @b20139d
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/baseline.spec.ts @b20139d
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/compatibility.spec.ts @b20139d
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/baseline.spec.ts @b20139d
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/compatibility.spec.ts @b20139d
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/baseline.spec.ts @b20139d
- review-log: approved by mai-code-2-flash — verified at 4db8953f97c8, validate exit 0 and tests 182/182 claimed, no recorded run cited; acceptance 3/3: (1) At exact merge 4db8953f97c82054e2aee58edc30e7ae33b1f282, compatibility.spec passed 11/11 with 118 assertions. It verifies PHP uses certified worker admission i… (2) baseline.spec passed 27/27 with 219 assertions, including stale ledger 0.11.4 vs baseline 0.11.2, deferred PHP 0.11.2 with project core 0.11.3/no false update,… (3) Durable release suite reports 182 pass / 0 fail / 1118 assertions; prepare-final-approved-full-suite.log reports the identical prepared full suite 182/182. pre…

## acceptance

- Run `bun test tools/scripts/release/engine/tests/compatibility.spec.ts --bail` to verify generated PHP core compatibility against its per-component adoption and recorded state, not the current project core unconditionally.
- Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts --bail` with the actual Release Engine prepare script in an isolated PHP candidate: prove repeated preparation is byte-idempotent; PHP 0.10.7 keeps its generated constant, compatibility manifest and ledger pin at 0.11.2 while project core is 0.11.3 and its generated changelog makes no false 0.11.3 update claim; then prove a later certified manifest adoption of 0.11.3 generates that exact update.
- Run `bun run validate` after the prepared-candidate regression to verify the generated compatibility manifest and PHP version constant remain aligned.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T04:12:14.166Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-f87349b3-all-G2/offline-dotnet-archive-environment"}
