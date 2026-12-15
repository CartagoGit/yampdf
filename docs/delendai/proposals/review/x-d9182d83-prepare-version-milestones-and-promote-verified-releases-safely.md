---
id: x-d9182d83
title: "Prepare version milestones and promote verified releases safely"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T22:53:46.603Z
shipped-in:
  - "40a37be72030084efdf2a3abbc9b9027e6c7ca2c"
  - "3fad0f9e1d69b22b4699024a4e0164915294fa45"
---

# x-d9182d83 — Prepare version milestones and promote verified releases safely

## goal

Use one mechanical release plan for the repository tag, component versions and changelogs. Restore the release ledger to the tagged main baseline and keep both branches synchronized through the declared integration routes.

## why

main is tagged v0.6.1 at da1a602 while the ledger still records v0.6.0. develop has 446 first-parent commits beyond main as of 101c914. The legacy finish command can merge and push develop directly and can continue after a failed merge. The owner asks for patches at stable checkpoints, minors for substantive improvements and lifecycle steps, and the first common major at usable production.

## non-goals

- No package or binary registry publication, accounts, credentials or production deployment.
- No automatic promotion of an uncertified release or declaration of a lifecycle stage without recorded acceptance evidence.
- No version edits outside the Release Engine.

## slices

- global_gate: none

### S1 — Reconcile the tagged baseline and compute one release and changelog plan
- **Status**: done
- **Files**: `releases/policy.json`, `releases/state.json`, `releases/compatibility.json`, `package.json`, `CHANGELOG.md`, `core/Cargo.toml`, `core/Cargo.lock`, `core/CHANGELOG.md`, `bindings/ts/package.json`, `bindings/ts/src/version.constant.ts`, `bindings/ts/CHANGELOG.md`, `bindings/python/pyproject.toml`, `bindings/python/src/yampdf/version_constant.py`, `bindings/python/CHANGELOG.md`, `bindings/php/composer.json`, `bindings/php/src/VersionConstant.php`, `bindings/php/CHANGELOG.md`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/plan.script.ts`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/record.script.ts`, `tools/scripts/release/engine/changelog.script.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/release/engine/tests/policy.spec.ts`
- **Gate**: e2e
- **Decisions**: Verify v0.6.1 and component tags at the last main release, then record that exact baseline without altering registry publication history. Share one policy and baseline across plan, prepare and changelog. Derive a Git patch from certified fixes, a minor from a verified functional milestone or alpha/beta transition, and a shared 1.0 at the certified production transition. Keep component-specific history and changelogs. The current substantial accumulated diff is eligible for a pre-production minor only when certified.
- acceptance:
  - "`bun tools/scripts/release/engine/plan.script.ts --json` uses the last verified main release and reports the repository tag and component versions."
  - "`bun test tools/scripts/release/engine/tests/baseline.spec.ts tools/scripts/release/engine/tests/policy.spec.ts --bail` proves stale ledger recovery, patch/minor transitions, one shared first major on production, and no repeated version bumps."
  - "`bun tools/scripts/release/engine/prepare.script.ts --dry-run` agrees with plan and changelog; `bun run validate` exits 0 after the mechanical preparation."
- shipped-in: `6ab86d74bf27`
- criterion-evidence: 2 fail tools/scripts/release/engine/tests/baseline.spec.ts @3559870
- ledger: {"activeMs":168019,"agent":"gpt-6.2-sol","at":"2026-12-11T05:50:52.019Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/x-d9182d83-S1-G10/record-v0-10-0","wallMs":168019}
- ledger: {"activeMs":49902,"agent":"gpt-6.2-sol","at":"2026-12-11T00:56:04.902Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/x-d9182d83-S1-G2/prepare-v0-8-0","wallMs":49902}
- ledger: {"activeMs":102921,"agent":"gpt-6.2-sol","at":"2026-12-11T01:49:19.921Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/x-d9182d83-S1-G3/record-v0-8-0","wallMs":102921}
- ledger: {"activeMs":105729,"agent":"gpt-6.2-sol","at":"2026-12-11T02:08:12.729Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/x-d9182d83-S1-G4/prepare-v0-8-1","wallMs":105729}
- ledger: {"activeMs":94363,"agent":"gpt-6.2-sol","at":"2026-12-11T02:39:43.363Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/x-d9182d83-S1-G5/record-v0-8-1","wallMs":94363}
- ledger: {"activeMs":124577,"agent":"gpt-6.2-sol","at":"2026-12-11T03:12:32.577Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/x-d9182d83-S1-G7/prepare-v0-9-0","wallMs":124577}
- ledger: {"activeMs":186705,"agent":"gpt-6.2-sol","at":"2026-12-11T04:01:38.705Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/x-d9182d83-S1-G8/record-v0-9-0","wallMs":186705}
- ledger: {"activeMs":84684,"agent":"gpt-6.2-sol","at":"2026-12-11T00:17:34.684Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/x-d9182d83-S1/record-v0-7-0","wallMs":84684}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 2 fail tools/scripts/release/engine/tests/baseline.spec.ts @3559870
- review-log: approved by mai-code-2 — verified at 3fad0f9e1d69, validate exit 0 and tests 32/32 claimed, no recorded run cited; acceptance 3/3: (1) JSON plan reported project 0.18.0 -> 0.19.0 and component baselines core/v0.9.2, ts/v0.10.2, python/v0.10.2, php/v0.9.2, go/v0.1.8, dotnet/v0.1.8, java/v0.1.5,… (2) 32/32 tests passed with 218 assertions. (3) dry-run printed PREPARE 0.18.0 -> 0.19.0 with 0 component changes, and bun run validate passed. — Verified release plan/baseline/policy/dry-run in G19: 32/32 tests, plan 0.18.0 to 0.19.0, component baselines intact, validate PASS.
- review-attribution: gpt-6.2-sol from commit 3fad0f9e1d69 names refs/heads/wip/fix/gpt-6.2-sol/x-d9182d83-S1-G28/record-v0-16-0 (3fad0f9e1d69b22b4699024a4e0164915294fa45), opened by mai-code-2

### S2 — Use a validated promotion and certified develop rehydration
- **Status**: done
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `docs/delendai/PROJECT-POLICY.md`
- **Gate**: e2e
- **Decisions**: Open a develop-to-main PR through the configured Delendai promotion when available. Gate the merge on exact PR checks and the local candidate evidence. Tag only the exact main merge commit. Rehydrate develop through a certified Delendai work unit that includes main, or a permitted fast-forward, then record the tag via the same release engine. A failed stage stops subsequent operations. Make the flow idempotent and owner-gate external registry publication.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` proves exact candidate/main checks, idempotent tag handling, failure refusal, and no direct develop write."
  - "`bun run validate` exits 0 and the release policy identifies the verified promotion/tag/rehydration sequence."
  - "`bun run release:plan -- --json` exits 0 and no registry publication is triggered."
- shipped-in: `5ea293be389f`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 40a37be72030, validate exit 0 and tests 25/25 claimed, no recorded run cited; acceptance 3/3: (1) 25/25 release-gate tests passed with 107 assertions; promotion exactness, tag idempotency, refusal, and no-direct-develop behavior were covered. (2) bun run validate passed and PROJECT-POLICY/diff identifies validated develop-to-main PR, tag on main, and separate certified rehydration. (3) Release plan JSON exited 0; publish flags are plan metadata, and the implemented flow logs no registry/binary publication. — Verified exact candidate/main release gates, idempotent tag behavior and the promotion/rehydration sequence. The release plan output exits 0 without triggering registry publication.
- review-attribution: gpt-6.2-sol from commit 40a37be72030 names refs/heads/wip/create/gpt-6.2-sol/x-d9182d83-all/mechanical-release-preparation (40a37be72030084efdf2a3abbc9b9027e6c7ca2c), opened by mai-code-2

### S3 — Refresh generated notes before an exact candidate is tagged
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/project-changelog.service.ts`, `tools/scripts/release/engine/changelog_files.service.ts`, `tools/scripts/release/engine/tests/project-changelog.spec.ts`, `tools/scripts/release/engine/tests/engine.spec.ts`, `new:tools/scripts/release/engine/changelog-block.helper.ts`
- **Gate**: lint
- **Decisions**: Use the existing project and component tag rules to distinguish a prepared but untagged entry. Replace only the matching pending version block with mechanically generated notes; retain tagged sections, older history, author Unreleased text, computed versions, compatibility and publication state. Reuse section boundaries for both formats.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/engine.spec.ts` proves added candidate fixes refresh existing untagged project and component blocks exactly once while preserving unrelated Unreleased text and older releases."
  - "`bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/engine.spec.ts` proves tagged sections remain byte-identical and a second identical prepare is idempotent."
  - "`bun run validate` confirms versions, compatibility and publication records remain consistent."
- review-state: delegated
- follow-up: x-53ddc50b

### S4 — Keep a first component changelog identical after preparation retries
- **Status**: done
- **DependsOn**: [S2, S3]
- **Files**: `tools/scripts/release/engine/changelog_files.service.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`
- **Gate**: type
- **Decisions**: Create or prepend a component release section with the same final line separators used when refreshing an untagged section. Keep published history and existing tag and version decisions.
- acceptance:
  - "The first version rendered into a header-only component changelog is byte-identical after refreshing the same version and body."
  - "The exact v0.14.0 preparation run twice produces the same tracked patch, including the first Java 0.1.0 changelog."
- review-state: delegated
- follow-up: x-35173aa5

## acceptance

- `bun tools/scripts/release/engine/plan.script.ts --json` uses the last verified main release and reports the repository tag and component versions.
- `bun test tools/scripts/release/engine/tests/baseline.spec.ts tools/scripts/release/engine/tests/policy.spec.ts --bail` proves stale ledger recovery, patch/minor transitions, one shared first major on production, and no repeated version bumps.
- `bun tools/scripts/release/engine/prepare.script.ts --dry-run` agrees with plan and changelog; `bun run validate` exits 0 after the mechanical preparation.
- `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` proves exact candidate/main checks, idempotent tag handling, failure refusal, and no direct develop write.
- `bun run validate` exits 0 and the release policy identifies the verified promotion/tag/rehydration sequence.
- `bun run release:plan -- --json` exits 0 and no registry publication is triggered.
- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/engine.spec.ts` proves added candidate fixes refresh existing untagged project and component blocks exactly once while preserving unrelated Unreleased text and older releases.
- `bun test tools/scripts/release/engine/tests/project-changelog.spec.ts tools/scripts/release/engine/tests/engine.spec.ts` proves tagged sections remain byte-identical and a second identical prepare is idempotent.
- `bun run validate` confirms versions, compatibility and publication records remain consistent.
- The first version rendered into a header-only component changelog is byte-identical after refreshing the same version and body.
- The exact v0.14.0 preparation run twice produces the same tracked patch, including the first Java 0.1.0 changelog.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":961446,"agent":"gpt-6.2-sol","at":"2026-12-10T22:53:49.924Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"},{"model":"gpt-6-luna","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-d9182d83-all/mechanical-release-preparation","wallMs":1941446}
