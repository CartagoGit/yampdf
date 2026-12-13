---
id: x-68fb581e
title: "Run Docs Playground and registry candidate negative tests on every integration"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T12:05:21.737Z
shipped-in:
  - "2b7dfff1e208"
---

# x-68fb581e — Run Docs Playground and registry candidate negative tests on every integration

## goal

Make the existing Docs navigation, verified-output rejection and registry provenance tests run in hosted checks before their outputs can be trusted.

## why

The Docs workflow builds and verifies the real static SDK examples but never invokes the Playground or verified-output unit tests. The always-on PR gate runs the Release Engine tests without the registry candidate receipt and provenance regressions. The separate manually dispatched Registry candidate workflow builds and verifies per-tag archives but cannot gate normal develop pushes or pull requests. The optional Java signing rehearsal also failed once in the pinned toolbox because GnuPG reported a time conflict while creating the ephemeral key; keep its slower external-tool test explicitly separate from the ordinary synthetic gate. Enabling the Docs suite at the recorded v0.19.0 ledger reproduced a stale assertion: it required a component with no registry to remain local even after its Git version was tagged. A Git release and a registry destination are independent facts.

## non-goals

- Publish a registry package, Pages site, release, or candidate artifact.
- Add installed-SDK execution manifests or a hosted runtime matrix.
- Change selected-surface certification, platform availability claims, workflow triggers, or the registry candidate preparation workflow.
- Provision extra tools for the ordinary gate or change the separately exercised Maven signing rehearsal.

## slices

- global_gate: none

### S1 — Wire lightweight regressions into the existing Docs and PR jobs
- **Status**: done
- **Files**: `.github/workflows/docs.yml`, `.github/workflows/pr.yml`, `apps/docs/tests/distribution.spec.ts`
- **Gate**: type
- **Decisions**: Run the existing static Docs and receipt-verifier suites after the frozen Bun install and before Rust/toolbox setup and exact-SHA output generation. Tests own intermediate app dist builds and the workflow still finishes by rebuilding the verified artifact for the exact revision. Run the existing registry candidate spec in the always-on PR gate, where the fixtures use synthetic local artifacts and fake forge responses. Exclude only the optional Maven bundle case by its established name; preserve its manual toolbox invocation and the explicitly requested Java package build in the separately dispatched workflow. Give both checks named steps so hosted output shows their execution independently. Check the Docs distribution table against the existing component registry and release ledger, including all component IDs, Git and registry evidence independently, and planned destinations. Keep the product data model and release state unchanged. Verify that hosted Docs runs its tests before exact SDK output verification and final Pages-path build, and uploads only the final exact-revision build.
- acceptance:
  - "`bun test apps/docs/tests/ tools/scripts/docs/playground-output.spec.ts --bail` proves both localized Playground routes and rejects stale, substituted, oversized, symlinked and format-invalid outputs. Distribution rows agree with the recorded Git and registry state even when every component carries an annotated Git release."
  - "`bun test tools/scripts/package/registry-candidate.spec.ts --test-name-pattern '^(?!.*Maven rehearsal bundle)' --bail` proves receipt, archive and exact-promotion negative cases without real registry access, GPG or Java; the existing Maven test remains directly runnable in the toolbox."
  - "`bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass. Exact integrated Docs and PR workflow logs identify the named regression steps, their exercised suites, and the final Docs artifact still derives from the exact candidate revision."
- criterion-evidence: 1 fail tools/scripts/docs/playground-output.spec.ts @0b6208b
- criterion-evidence: 2 fail tools/scripts/package/registry-candidate.spec.ts @0b6208b
- ledger: {"activeMs":82370,"agent":"gpt-6.2-sol","at":"2026-12-13T12:08:30.370Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-68fb581e-S1/run-docs-playground-and-registry-candidate","wallMs":82370}
- shipped-in: `2b7dfff1e208`
- criterion-evidence: 1 fail tools/scripts/docs/playground-output.spec.ts @0b6208b
- criterion-evidence: 2 fail tools/scripts/package/registry-candidate.spec.ts @0b6208b
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail tools/scripts/docs/playground-output.spec.ts @0b6208b
- criterion-evidence: 2 fail tools/scripts/package/registry-candidate.spec.ts @0b6208b
- criterion-evidence: 1 fail tools/scripts/docs/playground-output.spec.ts @0b6208b
- criterion-evidence: 2 fail tools/scripts/package/registry-candidate.spec.ts @0b6208b
- review-log: approved by mai-code-2-flash — verified at 2b7dfff1e208, validate exit 0 and tests 38/38 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g22): 19 pass, 0 fail, 343 expect() calls, exit 0 (915ms) across apps/docs/tests/ (4… (2) Ran exactly as declared: 19 pass, 0 fail, 1 filtered out (the Maven rehearsal bundle, excluded exactly by the negative-lookahead pattern), 48 expect() calls, e… (3) workflows.script.ts exit 0 with CI WORKFLOWS AUDIT PASS; bun run validate PASS exit 0. The named steps exist in the integrated workflows and carry the exact ga… — All three gates executed once each in the review worktree. The implementation-time criterion-evidence fail lines @0b6208b were WIP records at an intermediate commit. The optional Maven bundle case stays out of the ordinary gate by its established name with its manual toolbox invocation preserved (proven by the single filtered row). Non-goals hold: no publication, no runtime matrix, no certification/trigger/preparation changes, no extra tools for the ordinary gate.

## acceptance

- `bun test apps/docs/tests/ tools/scripts/docs/playground-output.spec.ts --bail` proves both localized Playground routes and rejects stale, substituted, oversized, symlinked and format-invalid outputs. Distribution rows agree with the recorded Git and registry state even when every component carries an annotated Git release.
- `bun test tools/scripts/package/registry-candidate.spec.ts --test-name-pattern '^(?!.*Maven rehearsal bundle)' --bail` proves receipt, archive and exact-promotion negative cases without real registry access, GPG or Java; the existing Maven test remains directly runnable in the toolbox.
- `bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass. Exact integrated Docs and PR workflow logs identify the named regression steps, their exercised suites, and the final Docs artifact still derives from the exact candidate revision.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T12:05:28.580Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-68fb581e-all/work"}
