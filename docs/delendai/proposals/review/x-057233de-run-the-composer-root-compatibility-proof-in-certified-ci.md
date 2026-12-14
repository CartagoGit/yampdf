---
id: x-057233de
title: "Run the Composer root compatibility proof in certified CI"
kind: fix
status: review
type: proposal
track: ci
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:13:29.030Z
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
- **Status**: review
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
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @27ee92f
- criterion-evidence: 3 pass tools/scripts/package/composer-root-compatibility.spec.ts @27ee92f

## acceptance

- `bun test tools/scripts/ci/certification.spec.ts --bail` proves a root composer.json change selects bindings and a Composer fixture change still selects the required CI surface.
- `bun tools/scripts/ci/workflows.script.ts` verifies bindings-tier1 runs the exact Composer compatibility test after the existing toolbox build, and `bun run validate` passes.
- `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` passes using the already-built yampdf-toolbox with Docker networking disabled; the test resolves Docker from PATH.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T20:13:33.713Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-057233de-all-G2/work"}
