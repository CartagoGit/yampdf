---
id: x-590de5fa
title: "The Release Engine's own suite is hermetic and green — it proves the version decision on a fixture, not on the project's own history"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-08
delendai-version: 0.4.7
createdAt: 2026-12-08T03:12:39.073Z
last-transition-id: 408c8525-4890-4f84-ad0e-00099cee1dd3
last-correlation-id: 408c8525-4890-4f84-ad0e-00099cee1dd3
last-transition-from: in-progress
last-transition-at: 2026-12-08T04:26:32.181Z
shipped-in:
  - "f9fdb2bee7a095bf2afc387e8b3f3301a80eb7bb"
  - "7f22a95589de6f934def97f88a645646f5042d57"
  - "ce2b5cb30a316aa1846c31ba7896906a7a6981de"
---

# x-590de5fa — The Release Engine's own suite is hermetic and green — it proves the version decision on a fixture, not on the project's own history

## goal

The Release Engine's test suite must pass on ANY checkout — shallow, tagless, or full — and must not depend on a specific historical tag of this project existing. It proves the version decision against a synthetic repository it builds itself.

## why

An independent audit read the GitHub Actions logs of develop and found the CI RED: the Release Engine job fails with 75 pass / 1 fail, and the failure is 'error: git rev-parse v0.6.1: fatal: ambiguous argument'. The audit named the mechanism (the gate job checks out with actions/checkout@v7 and no fetch-depth, so the history and the tags are absent) and proposed two fixes: an immediate fetch-depth/fetch-tags change, and a definitive one that stops a unit test from depending on the existence of a concrete historical version of the project. Both were reproduced here from the repository itself, and the reproduction surfaced a SECOND defect the audit did not see. (1) SHALLOW CHECKOUT: the 'gate' job in .github/workflows/pr.yml and the 'tier1-matrix' job in .github/workflows/nightly.yml both check out with a bare actions/checkout@v7, so the default fetch-depth of 1 applies and no tag is fetched. The suite resolves v0.6.1 (baseline.spec.ts:86) and the per-component tags core/v0.1.1, ts/v0.2.1, python/v0.2.1, php/v0.1.1; without the history those resolutions fail. Reproduced: 'git clone --depth 1 --no-tags' of this repository yields 71 pass / 5 fail with exactly the audited error. The tag v0.6.1 IS pushed to the origin (8845ef9), so the tag exists — the checkout is what lacks it. (2) FLAKY AGAINST THE DEFAULT TIMEOUT: on a FULL clone the suite still fails, 75 pass / 1 fail, but for a different reason — 'the plan is idempotent: planning twice yields the same versions' times out after 5000ms (5015ms). A second run of the same suite had that test pass at 4341ms, so the suite is riding the Bun default 5000ms limit and its outcome depends on machine speed. The cause is measurable: planRelease spawns a git subprocess per component per revision (5 components x 2 revisions x ls-tree+show) against a 534-file repository, and the whole suite takes 63s wall-clock even when it passes. Every OTHER suite in this repository's CI already passes '--timeout 60000' (bun test bindings/ts --timeout 60000, bun test apps/preview/tests/ --timeout 60000); the Release Engine suite is the only one that does not. The two defects compound: fixing only the checkout leaves a suite that still fails on a slow runner, and fixing only the timeout leaves a suite that cannot resolve its baseline. The DEFINITIVE fix is the one the audit named second and the one this repository's own policy already demands ('synthetic fixtures', PROJECT-POLICY inherited prohibitions): the suite must prove the version decision against a repository the test BUILDS, with its own commits and its own tags under its own control. That removes the dependency on this project's history entirely, so the suite is green on a shallow checkout and green on a full one, and it makes the proof independent of whatever the project version happens to be next. A fixture also fixes the cost: the engine reads through git.helper.ts, so a small fixture makes planRelease near-instant instead of multi-second, and the timeout stops being load-bearing.

## non-goals

- No change to the version policy, the bump rules, the registry, the ledger or the published artifacts
- No change to what the engine decides — only to what the test decides it against
- No registry publication (owner-gated)
- No change to the release flow: tagging still happens on main only, and develop is still rehydrated after a release
- No vendoring of git history into the repository

## slices

- global_gate: none

### S1 — The Release Engine git access is rooted, so a test can point it at a synthetic repository
- **Status**: done
- **Files**: `tools/scripts/release/engine/git.helper.ts`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/fingerprint.service.ts`, `tools/scripts/release/engine/surface.analyzer.ts`
- **Gate**: type
- **Decisions**: Every git access the engine makes already funnels through git.helper.ts (git, listFiles, readFile, resolveRevision, componentBaseline), which is what makes this change possible without touching the decision logic. The helper root becomes a parameter with the repository root as its default, so every existing caller keeps working unchanged and the production behaviour is identical. The planner receives the root it analyses and passes it down to the fingerprint and surface analysers, which read through the same helper. loadRegistry already takes a root, so it needs no change in shape, only in being reachable from a fixture. The default stays the project root: the release scripts (plan, prepare, record, tag, changelog) keep analysing the project, unchanged.
- acceptance:
  - "`bun x tsc --noEmit` exits 0 and reports no error in tools/scripts/release/engine/git.helper.ts — the git root is a parameter with the project root as its default"
  - "`bun x tsc --noEmit` exits 0 and reports no error in tools/scripts/release/engine/planner.service.ts — the planner passes the root it analyses down to the fingerprint and surface analysers"
  - "`bun run validate` exits 0 and the release engine still analyses THIS project by default: `bun run release:plan` exits 0 and its plan names the same per-component baselines (core/v0.1.1, ts/v0.2.1, python/v0.2.1, php/v0.1.1) it named before the change"
- ledger: {"activeMs":104625,"agent":"minimax-m3.1-flash","at":"2026-12-08T03:23:15.625Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/minimax-m3.1-flash/x-590de5fa-S1/rooted-git-access","wallMs":104625}
- shipped-in: `ce2b5cb30a31`
- review-state: done
- review-implementer: minimax-m3.1-flash
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at ce2b5cb30a31, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) Typecheck exited 0; reviewed git.helper.ts Root parameter and ROOT defaults on git/listFiles/readFile/resolveRevision/tag and baseline helpers. (2) Typecheck exited 0; reviewed root propagation from planRelease into resolveRevision, componentBaseline, manifestVersion, extractSurface and every fingerprint h… (3) bun run validate exited 0; bun run release:plan exited 0 and reported core 0.1.1, ts 0.2.1, python 0.2.1 and php 0.1.1 as the baselines before calculating the … — Independent review of S1 at delivery ce2b5cb30a316aa1846c31ba7896906a7a6981de. Reviewed 8bb0036: git.helper exports Root and defaults every git helper to the production repository; planner receives and threads it through fingerprint and surface reads; registry already accepted a root. Production scripts call planRelease without a root and retain the same behavior. Reproduced whole-project typecheck, this project's release plan, and full validation on the current merged tree; no release decision or version rule changed.

### S2 — The suite proves the version decision against a synthetic repository it builds itself
- **Status**: done
- **Files**: `new:tools/scripts/release/engine/tests/fixture.helper.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`, `tools/scripts/release/engine/tests/fingerprint.spec.ts`
- **Gate**: type
- **Decisions**: The suite stops resolving this project history. A fixture helper builds a temporary git repository with controlled commits and controlled tags: its own project tag and its own per-component tags. The proofs that needed v0.6.1 become proofs against the fixture tag, and the proofs that needed the project per-component tags become proofs against the fixture ones. The fixture is SYNTHETIC (PROJECT-POLICY inherited prohibitions), it is created under the test own temporary directory and it is removed when the test ends. The properties that must still be proven are the ones the audit and the proposal x-3311ebfa are about, and they are preserved rather than dropped: a first release is not a bump, the bump applies to the baseline and never to the carried version, a version never decreases, preparing twice yields the same version, and each component finds its OWN baseline tag. The suite additionally proves it is hermetic by asserting it does not read the project history: a test that read v0.6.1 would fail on a tagless checkout, and that failure IS the proof.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/baseline.spec.ts` exits 0 and the test proves the version decision against the FIXTURE: a component that was NEVER released publishes the version it carries, proved against the FIXTURE own tag and not against this project v0.6.1"
  - "`bun test tools/scripts/release/engine/tests/baseline.spec.ts` exits 0 and the test proves the bump is applied to the component BASELINE version and never to the carried one, and that preparing twice yields the same version"
  - "`bun test tools/scripts/release/engine/tests/baseline.spec.ts` exits 0 and the test proves each component finds its OWN baseline tag, against the fixture per-component tags"
  - "`bun test tools/scripts/release/engine/tests/baseline.spec.ts` exits 0 and the suite is HERMETIC: it runs green in a checkout with NO history and NO tags — the test proves it by asserting it resolves no tag of this project"
  - "`bun test tools/scripts/release/engine/tests/ --timeout 60000` exits 0 and the whole suite completes in under 10 seconds, because the fixture is small and the engine no longer walks 534 files of this project per component"
- shipped-in: `5f59f874edc0`
- review-state: done
- review-implementer: minimax-m3.1-flash
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 7f22a95589de, validate exit 0 and tests 77/77 claimed, no recorded run cited; acceptance 5/5: (1) Baseline suite passed 15/15 with 62 expectations; the unreleased fixture component resolves from the fixture and returns its carried version, while real projec… (2) Baseline suite passed 15/15; baseline-vs-carried, non-decrease, and three-run repeatability cases all passed. (3) Baseline suite passed 15/15; core and lib each resolved their own fixture-local per-component tag. (4) Baseline suite passed 15/15; explicit attempts to resolve v0.6.1, v0.5.0, core/v0.1.1 and ts/v0.2.1 in the fixture root all throw, while fixture tags resolve. (5) Whole Release Engine suite passed 77/77, 334 expectations, in 4.45 seconds; typecheck and bun run validate also exited 0. — Independent gpt-6-luna review of S2 at the integrated delivery 7f22a95589de6f934def97f88a645646f5042d57. Verified synthetic repository setup/cleanup, first-release carried-version behavior, baseline bump rather than carried bump, non-decrease, repeatability, own per-component baseline tags, explicit refusal of this project's real tags, fingerprint isolation/stability, and the full suite's timing. Reproduced 15/15 baseline, 9/9 fingerprint, 77/77 whole suite in 4.45s, whole-project typecheck, and bun run validate.

### S3 — The CI jobs that run the Release Engine suite check out the history and the tags it reads
- **Status**: done
- **Files**: `.github/workflows/pr.yml`, `.github/workflows/nightly.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: The gate job in pr.yml and the tier1-matrix job in nightly.yml both check out with a bare actions/checkout@v7, so the default fetch-depth of 1 applies and no tag is fetched; the changes job in pr.yml already declares fetch-depth: 0, which is why the surface detection worked while the Release Engine job did not. Both jobs that run the Release Engine suite now declare fetch-depth: 0 and fetch-tags: true, so the history and the tags are present whatever the checkout depth. The suite also gets the --timeout 60000 every other suite in these workflows already has: the Release Engine suite is the only one running without it, and its own cost (a git subprocess per component per revision) is what makes the 5000ms default a coin flip. The workflow audit is extended to PROVE the invariant rather than to read it: it asserts that every job running the Release Engine suite declares the history and the tags, and it asserts that the suite declares a timeout, so a future edit that drops one of those two is caught by the audit instead of by a red CI.
- acceptance:
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit refuses a workflow whose job runs the Release Engine suite WITHOUT fetch-depth: 0 and fetch-tags: true"
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit refuses a workflow that runs the Release Engine suite WITHOUT a timeout"
  - "`bun run validate` exits 0 and the workflow audit still passes with the corrected workflows"
  - "`bun x tsc --noEmit` exits 0 (the whole project typechecks)"
- review-state: done
- review-implementer: minimax-m3.1-flash
- review-reviewer: gpt-6-luna
- review-log: resubmitted by Egypt — carried for minimax-m3.1-flash: every commit it brings was made in minimax-m3.1-flash's unit before Egypt's was entered
- review-log: approved by gpt-6-luna — verified at f9fdb2bee7a0, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 4/4: (1) Command exited 0; synthetic shallow/tagless Release Engine job was refused for missing checkout depth and tags. (2) Command exited 0; synthetic Release Engine job without timeout was refused. (3) Full validate exited 0 and the standalone audit emitted CI WORKFLOWS AUDIT PASS. (4) Whole-project TypeScript typecheck exited 0 with no diagnostics. — Independent review in gpt-6-luna-x-590de5fa-S3. The audit identifies only jobs executing tools/scripts/release/engine/tests, inspects the checkout step's own with block, rejects missing depth/tags and timeout via three synthetic probes, and the real PR gate/nightly tier1 jobs now satisfy all constraints. Review unit reproduced workflow audit, full validate, and whole-project typecheck on develop delivery f9fdb2bee7a095bf2afc387e8b3f3301a80eb7bb.
- shipped-in: `f9fdb2bee7a0`

## acceptance

- `bun x tsc --noEmit` exits 0 and reports no error in tools/scripts/release/engine/git.helper.ts — the git root is a parameter with the project root as its default
- `bun x tsc --noEmit` exits 0 and reports no error in tools/scripts/release/engine/planner.service.ts — the planner passes the root it analyses down to the fingerprint and surface analysers
- `bun run validate` exits 0 and the release engine still analyses THIS project by default: `bun run release:plan` exits 0 and its plan names the same per-component baselines (core/v0.1.1, ts/v0.2.1, python/v0.2.1, php/v0.1.1) it named before the change
- `bun test tools/scripts/release/engine/tests/baseline.spec.ts` exits 0 and the test proves the version decision against the FIXTURE: a component that was NEVER released publishes the version it carries, proved against the FIXTURE own tag and not against this project v0.6.1
- `bun test tools/scripts/release/engine/tests/baseline.spec.ts` exits 0 and the test proves the bump is applied to the component BASELINE version and never to the carried one, and that preparing twice yields the same version
- `bun test tools/scripts/release/engine/tests/baseline.spec.ts` exits 0 and the test proves each component finds its OWN baseline tag, against the fixture per-component tags
- `bun test tools/scripts/release/engine/tests/baseline.spec.ts` exits 0 and the suite is HERMETIC: it runs green in a checkout with NO history and NO tags — the test proves it by asserting it resolves no tag of this project
- `bun test tools/scripts/release/engine/tests/ --timeout 60000` exits 0 and the whole suite completes in under 10 seconds, because the fixture is small and the engine no longer walks 534 files of this project per component
- `bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit refuses a workflow whose job runs the Release Engine suite WITHOUT fetch-depth: 0 and fetch-tags: true
- `bun tools/scripts/ci/workflows.script.ts` exits 0 and the audit refuses a workflow that runs the Release Engine suite WITHOUT a timeout
- `bun run validate` exits 0 and the workflow audit still passes with the corrected workflows
- `bun x tsc --noEmit` exits 0 (the whole project typechecks)

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"minimax-m3.1-flash","at":"2026-12-08T03:12:49.350Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"phase":"create","unit":"wip/create/minimax-m3.1-flash/x-590de5fa-all/release-engine-hermetic-suite"}
