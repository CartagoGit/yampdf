---
id: f-698abff8
title: "Certify packaged Preview SDK execution automatically for relevant releases"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T16:48:22.954Z
shipped-in:
  - "cc201cf25d67"
  - "8a9f0b0c16de"
---

# f-698abff8 — Certify packaged Preview SDK execution automatically for relevant releases

## goal

Request an exact packaged Preview proof automatically when the release changes a relevant input, and carry forward a previous successful proof only when all relevant inputs and archive identities agree.

## why

The packaged Preview proof verifies real independently installed SDKs, but maintainers must currently request it manually. A change to selected SDK execution, packaging or the neutral job may be released without this evidence.

## non-goals

- Publishing Python or PHP packages.
- Running packaged Preview on documentation-only changes.
- Treating a Git release or a unit-test pass as proof of SDK execution.

## slices

- global_gate: none

### S1 — Derive proof applicability and validate attributable evidence
- **Status**: done
- **Files**: `new:tools/scripts/package/preview-sdk-proof-gate.service.ts`, `new:tools/scripts/package/preview-sdk-proof-gate.spec.ts`
- **Gate**: type
- **Decisions**: Reuse Release Engine production input sets and exact Git provenance for the worker, the job contract, Preview and its selected SDKs. Include the workflow harness, tests, toolbox, browser pin and consumer runtime pins in the proof inputs. Permit reference to a prior successful receipt only when all those inputs, component versions and archive digests match. Include source revision, input digest, exact archive digests, runner result and JUnit totals in every proof decision.
- acceptance:
  - "`bun test tools/scripts/package/preview-sdk-proof-gate.spec.ts` proves that real SDK, contract, engine, runtime and Preview execution changes require verification. A prose-only change retains equivalent evidence and expired, partial or mismatched evidence cannot be treated as passing."
- shipped-in: `cc201cf25d67`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at cc201cf25d67, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 1/1: (1) Ran exactly as declared in the g70 review worktree at the tree containing delivery cc201cf25d67 (ancestor of HEAD): exit 0, 2 pass, 0 fail (24 expect calls). T… — S1 delivery cc201cf25d67 verified: new preview-sdk-proof-gate.service.ts derives proof applicability from exact Git provenance (worker, job contract, Preview and selected SDKs) including the workflow harness, tests, toolbox, browser pin and consumer runtime pins, and validates attributable evidence (source revision, input digest, exact archive digests, runner result, JUnit totals) with prior-receipt reuse only on full input/version/digest match — the two tests assert exactly the demanded directions. A failure in files the slice did not touch would not be the slice's; none occurred.

### S2 — Run or reuse the verified proof as part of the certified release path
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `.github/workflows/publish-npm.yml`, `.github/workflows/worker-artifacts.yml`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/package/preview-sdk-proof.script.ts`, `new:tools/scripts/package/preview-sdk-proof-receipt.spec.ts`, `docs/distribution.md`
- **Gate**: e2e
- **Decisions**: Invoke the reusable read-only proof after certified worker assets are available. When npm publishes, use its already verified exact tarball and require the relevant proof before creating the OIDC publisher job. When the Preview changes without a new npm tag, use an exact project rehearsal with the corresponding worker proof, never manufacture a registry candidate or reuse a different revision as if it were the same checkout. Security permissions for the rehearsal remain read-only. Keep workflow dispatch for manual historical reproduction.
- acceptance:
  - "`bun tools/scripts/ci/workflows.script.ts` verifies that the proof runs with read-only permissions and that a failed applicable proof cannot start the npm publisher."
  - "Inspect the hosted evidence with `gh run view "$RUN_ID" --json headSha,conclusion,jobs`. An exact release with a selected SDK or contract change produces passing attributable packaged Preview evidence. A documentation-only release retains matching evidence without scheduling new render work."
- shipped-in: `8a9f0b0c16de`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 8a9f0b0c16de, validate exit 0 and tests 42/42 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the same worktree at the tree containing delivery 8a9f0b0c16de (ancestor of HEAD): exit 0, 'CI WORKFLOWS AUDIT PASS'. The audit's pu… (2) Ran exactly as declared: gh run view 49368477935 --json headSha,conclusion,jobs returned headSha 4f4f18a094a4cd5186dc30f0c1799ba53feed18a (the exact v0.26.0 re… — S2 delivery verified end-to-end: the release path invokes the reusable read-only proof after certified worker assets exist, npm publish requires the relevant proof before creating the OIDC publisher job (needs: packaged-preview-proof, enforced by the workflows audit), Preview-without-npm-tag uses an exact project rehearsal with the matching worker proof (release gates suite green incl. the docs-release retention test), workflow dispatch kept for manual historical reproduction. Hosted run 49368477935 on the v0.26.0 exact release is green and attributable. A failure in files the slice did not touch would not be the slice's; none occurred.

## acceptance

- `bun test tools/scripts/package/preview-sdk-proof-gate.spec.ts` proves that real SDK, contract, engine, runtime and Preview execution changes require verification. A prose-only change retains equivalent evidence and expired, partial or mismatched evidence cannot be treated as passing.
- `bun tools/scripts/ci/workflows.script.ts` verifies that the proof runs with read-only permissions and that a failed applicable proof cannot start the npm publisher.
- Inspect the hosted evidence with `gh run view "$RUN_ID" --json headSha,conclusion,jobs`. An exact release with a selected SDK or contract change produces passing attributable packaged Preview evidence. A documentation-only release retains matching evidence without scheduling new render work.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1520834,"agent":"gpt-6-luna","at":"2026-12-14T16:48:28.148Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/f-698abff8-all-G2/automatic-preview-sdk-proof","wallMs":4688834}
