---
id: x-dde4c6d1
title: "Release Engine hardening — idempotent versioning, per-component baselines, executable rules, precise fingerprints"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-04
delendai-version: 0.4.4
createdAt: 2026-12-04T07:28:04.441Z
last-transition-id: e379d323-8c7e-4122-b832-375006d7587f
last-correlation-id: e379d323-8c7e-4122-b832-375006d7587f
last-transition-from: in-progress
last-transition-at: 2026-12-04T07:48:14.240Z
shipped-in:
  - "5620730f66a5"
  - "fed86086b0a1"
---

# x-dde4c6d1 — Release Engine hardening — idempotent versioning, per-component baselines, executable rules, precise fingerprints

## goal

Make the Release Engine's decisions correct and mechanical: (1) the version bump is always computed from the component's RELEASE baseline, so prepare() is idempotent (running it three times yields the same version, not three increments); (2) every component has its OWN baseline, taken from its own release tag, so a component that did not change is never re-versioned; (3) the classification rules live in releases/policy.json as data the engine interprets, so the policy and the code cannot disagree; (4) the fingerprints distinguish source, dependencies, build inputs and the shipped artifact.

## why

An independent audit of the released v0.6.1 found the engine can enter a version loop, and the defect reproduces: prepare() three times in a row moved core 0.1.1 → 0.1.2 → 0.1.3 → 0.1.4 and the TypeScript binding 0.2.1 → 0.3.0 → 0.4.0 → 0.5.0, with no new functionality. Two causes, both structural: the bump is computed from the version the engine itself just wrote instead of from the version the component carried at its last release, and the release tooling never records the release in the ledger, so the baseline stayed at v0.6.0 while the manifests already carried v0.6.1's versions. The ground truth already exists in the repository — each component has its own release tag (core/v0.1.1, ts/v0.2.1, python/v0.2.1, php/v0.1.1) — so the baseline can be derived from git and can never go stale.

## non-goals

- No registry publication (owner-gated)
- No change to the component versions that v0.6.1 already shipped
- No contract change
- No behaviour change in the product

## slices

- global_gate: lint

### S1 — Idempotent versioning + per-component baselines + the ledger records the release
- **Status**: done
- **Files**: `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/git.helper.ts`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/registry.helper.ts`, `tools/scripts/release/release.script.ts`, `new:tools/scripts/release/engine/tests/baseline.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "the plan computes each component's bump from that component's own release baseline (its newest reachable `<component>/v*` tag), never from the version the engine itself last wrote, so the reference version is stable across runs"
  - "prepare() run three times in a row leaves the manifests at the SAME version (reproduction: with the old arithmetic it moved core 0.1.1 → 0.1.2 → 0.1.3 → 0.1.4 and ts 0.2.1 → 0.3.0 → 0.4.0 → 0.5.0)"
  - "a component whose sources did not change since its own release tag is reported as unchanged and is not re-versioned, even when another component changed"
  - "the release tooling records the release it just cut in releases/state.json (tag, revision and the versions each component carried), and the ledger's recorded baseline matches the tags in git"
- shipped-in: `540ad29ab7a3`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.8
- review-log: approved by claude-opus-4.8 — verified at 540ad29ab7a3, the delivery that includes the fix of the reviewer's own finding (prepare() re-runs exited 1; now a clean skip); acceptance 4/4 verified. Round-2 independent verification by claude-sonnet-4.6 at 540ad29ab7a3: validate exit 0, tsc exit 0, engine suite 71/71, prepare() three consecutive runs in a fresh tagged clone all exit 0 with the manifests identical after run 1 and run 3 (core 0.1.1 skip, ts 0.3.0, python 0.3.0, php 0.2.0), each component's own release tag as its baseline, the policy flip and unknown-condition proofs, and the four distinct fingerprints with the lockfile read from the component's own directory. The earlier verification at 5620730f66a5 (70/70) stays in the history.

### S2 — The classification rules in releases/policy.json are what the engine executes
- **Status**: done
- **Files**: `releases/policy.json`, `tools/scripts/release/engine/classify.service.ts`, `new:tools/scripts/release/engine/tests/policy.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "the classification rules live in releases/policy.json as ordered, machine-readable rules (id + a declared condition + the bump), and classify.service.ts INTERPRETS them instead of re-implementing them as conditionals"
  - "changing a rule in releases/policy.json changes the engine's decision (negative proof: flip a rule's bump and the plan's outcome changes), and a rule with an unknown condition is a hard error rather than a silent default"
  - "the engine's own tests cover every rule in the policy and fail if the policy and the engine disagree"
- shipped-in: `fed86086b0a1`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.8
- review-log: approved by claude-opus-4.8 — verified at 540ad29ab7a3, the delivery that includes the fix of the reviewer's own finding (prepare() re-runs exited 1; now a clean skip); acceptance 4/4 verified. Round-2 independent verification by claude-sonnet-4.6 at 540ad29ab7a3: validate exit 0, tsc exit 0, engine suite 71/71, prepare() three consecutive runs in a fresh tagged clone all exit 0 with the manifests identical after run 1 and run 3 (core 0.1.1 skip, ts 0.3.0, python 0.3.0, php 0.2.0), each component's own release tag as its baseline, the policy flip and unknown-condition proofs, and the four distinct fingerprints with the lockfile read from the component's own directory. The earlier verification at 5620730f66a5 (70/70) stays in the history.

### S3 — Precise fingerprints: source, dependencies, build inputs, artifact
- **Status**: done
- **Files**: `tools/scripts/release/engine/fingerprint.service.ts`, `new:tools/scripts/release/engine/tests/fingerprint.spec.ts`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "each component's fingerprint set distinguishes source (production code), dependencies (the effective production dependency set, including the crate's OWN lockfile), build inputs (everything the build reads) and the artifact (the content that actually ships)"
  - "the crate's lockfile is read from the component's own directory (not the repository root), and a lockfile outside the component's path never affects its fingerprint"
  - "a change that only touches tests, docs or CI leaves the source and artifact fingerprints untouched, and a change to the production dependency set moves the dependency fingerprint"
- shipped-in: `fed86086b0a1`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.8
- review-log: approved by claude-opus-4.8 — verified at 540ad29ab7a3, the delivery that includes the fix of the reviewer's own finding (prepare() re-runs exited 1; now a clean skip); acceptance 4/4 verified. Round-2 independent verification by claude-sonnet-4.6 at 540ad29ab7a3: validate exit 0, tsc exit 0, engine suite 71/71, prepare() three consecutive runs in a fresh tagged clone all exit 0 with the manifests identical after run 1 and run 3 (core 0.1.1 skip, ts 0.3.0, python 0.3.0, php 0.2.0), each component's own release tag as its baseline, the policy flip and unknown-condition proofs, and the four distinct fingerprints with the lockfile read from the component's own directory. The earlier verification at 5620730f66a5 (70/70) stays in the history.

## acceptance

- the plan computes each component's bump from that component's own release baseline (its newest reachable `<component>/v*` tag), never from the version the engine itself last wrote, so the reference version is stable across runs
- prepare() run three times in a row leaves the manifests at the SAME version (reproduction: with the old arithmetic it moved core 0.1.1 → 0.1.2 → 0.1.3 → 0.1.4 and ts 0.2.1 → 0.3.0 → 0.4.0 → 0.5.0)
- a component whose sources did not change since its own release tag is reported as unchanged and is not re-versioned, even when another component changed
- the release tooling records the release it just cut in releases/state.json (tag, revision and the versions each component carried), and the ledger's recorded baseline matches the tags in git
- the classification rules live in releases/policy.json as ordered, machine-readable rules (id + a declared condition + the bump), and classify.service.ts INTERPRETS them instead of re-implementing them as conditionals
- changing a rule in releases/policy.json changes the engine's decision (negative proof: flip a rule's bump and the plan's outcome changes), and a rule with an unknown condition is a hard error rather than a silent default
- the engine's own tests cover every rule in the policy and fail if the policy and the engine disagree
- each component's fingerprint set distinguishes source (production code), dependencies (the effective production dependency set, including the crate's OWN lockfile), build inputs (everything the build reads) and the artifact (the content that actually ships)
- the crate's lockfile is read from the component's own directory (not the repository root), and a lockfile outside the component's path never affects its fingerprint
- a change that only touches tests, docs or CI leaves the source and artifact fingerprints untouched, and a change to the production dependency set moves the dependency fingerprint
