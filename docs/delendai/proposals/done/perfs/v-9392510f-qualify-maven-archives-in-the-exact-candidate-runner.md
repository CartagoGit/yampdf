---
id: v-9392510f
title: "Qualify Maven archives in the exact candidate runner"
kind: perf
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T03:11:15.732Z
shipped-in:
  - "deec17e6eb100f72fdc0ffff0739259132cd7e30"
---

# v-9392510f — Qualify Maven archives in the exact candidate runner

## goal

Eliminate the separate cold toolbox build before private Maven qualification of a newly certified version.

## why

Maven Central publication run 52264021114 built the canonical toolbox twice before registry authentication. The separate private qualification step spent 187 seconds building its toolbox and about 27 seconds proving the candidate. A candidate already has the exact cold image when its package source and the pinned workflow revision match.

## non-goals

- Changing registry credentials, signing, public Maven consumer verification, historical release admission, or letting any publishing proof consume a mutable develop cache.

## slices

- global_gate: none

### S1 — Carry exact read-only Maven qualification through the registry candidate workflow
- **Status**: done
- **Files**: `.github/workflows/registry-candidate.yml`, `.github/workflows/publish-maven.yml`, `tools/scripts/package/registry-publication-rehearsal.script.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `tools/scripts/package/maven-diagnostic.script.ts`, `tools/scripts/package/maven-diagnostic.spec.ts`
- **Gate**: type
- **Decisions**: Require explicit canonical Maven caller, Java component and protected main workflow route before private qualification. Reuse the image only when the verified candidate source, expected workflow revision and actual workflow revision coincide. Otherwise build the current canonical toolbox in the read-only runner before proof. Keep cold and disconnected warm runtime fixtures independent of dependency seeding. Preserve same-run and same-attempt archive, proof and admission checks before protected publishing. The diagnostic validates the standalone qualification job for legacy attempts and the two exact nested qualification steps for fused attempts. Reject missing and ambiguous evidence.
- acceptance:
  - "Run `bun test tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/package/maven-diagnostic.spec.ts`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`. Reject wrong caller, wrong package, wrong revision reuse, incomplete proof and cross-run artifact attempts."
  - "Rehearse the same exact Maven candidate and the cold/warm installed consumer in read-only CI. Compare private qualification with `gh run view 52264021114`; require unchanged admission evidence and exactly one cold toolbox build for a matching revision."
- shipped-in: `bc73d66b5c8c`
- ledger: {"activeMs":114852,"agent":"gpt-6.2-sol","at":"2026-12-29T03:34:05.852Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-9392510f-S1/qualify-maven-archives-in-the-exact-candidate","wallMs":1015852}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/registry-publication-workflows.spec.ts,tools/scripts/package/maven-diagnostic.spec.ts @25a6655
- review-log: approved by gpt-6-luna — verified at deec17e6eb10, validate exit 0 and tests 86/87 claimed, no recorded run cited; acceptance 2/2: (1) The two specified Bun suites passed 86 with one existing skip (87 total); workflow audit, typecheck and validate all exited 0. Caller and run/artifact guards a… (2) Read-only run 52442125802 succeeded on exact merge deec17e6eb100f72fdc0ffff0739259132cd7e30. Hosted proof and local candidate bind the same version, source, pr… — Independent exact review passed focused specs and all project gates, checked the exact hosted read-only rehearsal and candidate digests, and confirmed rehearsal cannot set protected Maven admission or publish.

## acceptance

- Run `bun test tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/package/maven-diagnostic.spec.ts`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`. Reject wrong caller, wrong package, wrong revision reuse, incomplete proof and cross-run artifact attempts.
- Rehearse the same exact Maven candidate and the cold/warm installed consumer in read-only CI. Compare private qualification with `gh run view 52264021114`; require unchanged admission evidence and exactly one cold toolbox build for a matching revision.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T03:11:21.134Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-9392510f-all/work"}
