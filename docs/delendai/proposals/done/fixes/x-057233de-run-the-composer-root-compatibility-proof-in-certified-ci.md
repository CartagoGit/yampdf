---
id: x-057233de
title: "Run the Composer root compatibility proof in certified CI"
kind: fix
status: done
type: proposal
track: ci
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:13:29.030Z
shipped-in:
  - "63141987c4af"
---

# x-057233de — Run the Composer root compatibility proof in certified CI

## goal

Gate root Composer adapter and tag compatibility changes with the existing isolated Composer fixture in the Linux bindings job, reusing its already-built toolbox image.

## why

The Composer root compatibility fixture proves the public root manifest, PHP component adapter, SemVer project tag and real Composer autoload behavior without network access. It currently has only local proposal evidence and is not included in the normal pull-request workflow. The bindings-tier1 job already builds the repository toolbox with Docker and is the existing Linux integration point. Root composer.json also needs to select that job explicitly, while its internal PHP component manifest already matches the binding path patterns.

## non-goals

- Register or publish the package on Packagist, publish a release, or change component versions and tags.
- Add a job or toolbox image; reuse the existing bindings-tier1 toolbox build.
- Change PHP worker provisioning, consumer repository configuration, or publication policy.

## slices

- global_gate: none

### S1 — Select Composer manifest changes and run the offline fixture in bindings CI
- **Status**: done
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/package/composer-root-compatibility.spec.ts`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Add the repository-root composer.json to only the existing bindings certification selection so its change requires bindings-tier1 while core-suite may remain skipped. Keep Composer test-fixture changes covered by the existing tools/** selection. Run bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail in bindings-tier1 after its current bun run toolbox build; do not build a second image or introduce another job. Update the test's Docker executable invocation to resolve docker from PATH so supported local Docker installations are not tied to /usr/bin/docker; keep CI execution on Ubuntu. The workflow audit must verify both selection and exact test ordering after the toolbox build. In docs, describe Packagist setup as owner-side: for an eligible project tag, sign in through GitHub, use Packagist Submit, submit https://github.com/CartagoGit/yampdf once, then check the package list for automatic GitHub sync. Keep composer require yampdf/yampdf as the separate consumer instruction and do not imply the package is already public.
- acceptance:
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` proves a root composer.json change selects bindings and a Composer fixture change still selects the required CI surface."
  - "`bun tools/scripts/ci/workflows.script.ts` verifies bindings-tier1 runs the exact Composer compatibility test after the existing toolbox build, and `bun run validate` passes."
  - "`bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` passes using the already-built yampdf-toolbox with Docker networking disabled; the test resolves Docker from PATH."
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @27ee92f
- criterion-evidence: 3 pass tools/scripts/package/composer-root-compatibility.spec.ts @27ee92f
- ledger: {"activeMs":551276,"agent":"gpt-6-luna","at":"2026-12-14T20:27:42.276Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-057233de-S1/run-the-composer-root-compatibility-proof-in","wallMs":551276}
- shipped-in: `63141987c4af`
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @27ee92f
- criterion-evidence: 3 pass tools/scripts/package/composer-root-compatibility.spec.ts @27ee92f
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @27ee92f
- criterion-evidence: 3 pass tools/scripts/package/composer-root-compatibility.spec.ts @27ee92f
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @27ee92f
- criterion-evidence: 3 pass tools/scripts/package/composer-root-compatibility.spec.ts @27ee92f
- review-log: approved by mai-code-2-flash — verified at 63141987c4af, validate exit 0 and tests 80/80 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in the g93 review worktree at the tree containing delivery 63141987c4af + its pack commits (all ancestors of HEAD): exit 0, 79 pass, 0 … (2) Both ran exactly as declared: workflows audit exit 0 ('CI WORKFLOWS AUDIT PASS' — its bindings-tier1 check requires the exact composer-root-compatibility invoc… (3) Ran exactly as declared: exit 0, 1 pass, 0 fail (14 expect calls, 6.83s) through the already-built yampdf-toolbox offline containers. The delivery commit pins … — Delivery verified end-to-end: the Composer root compatibility proof now runs inside certified CI (bindings-tier1 after the toolbox build, enforced by the workflows audit and reflected in the certification fingerprint) with the fixture keeping offline toolbox containers and the platform-correct Docker resolution. All three gate groups first-attempt green. No defects in the delivery.

## acceptance

- `bun test tools/scripts/ci/certification.spec.ts --bail` proves a root composer.json change selects bindings and a Composer fixture change still selects the required CI surface.
- `bun tools/scripts/ci/workflows.script.ts` verifies bindings-tier1 runs the exact Composer compatibility test after the existing toolbox build, and `bun run validate` passes.
- `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` passes using the already-built yampdf-toolbox with Docker networking disabled; the test resolves Docker from PATH.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T20:13:33.713Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-057233de-all-G2/work"}
