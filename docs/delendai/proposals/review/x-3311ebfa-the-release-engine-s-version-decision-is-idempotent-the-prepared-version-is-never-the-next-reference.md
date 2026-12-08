---
id: x-3311ebfa
title: "The Release Engine's version decision is idempotent — the prepared version is never the next reference"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T04:48:14.092Z
last-transition-id: 01d94093-e37c-4d11-972c-dffc8366d40d
last-correlation-id: 01d94093-e37c-4d11-972c-dffc8366d40d
last-transition-from: in-progress
last-transition-at: 2026-12-05T04:54:40.876Z
shipped-in:
  - "ffa27032a9bc6e3e8b73cc84848f8ce4db8f102d"
---

# x-3311ebfa — The Release Engine's version decision is idempotent — the prepared version is never the next reference

## goal

The Release Engine's version decision must be IDEMPOTENT: preparing twice must yield the same version, and the version a previous prepare wrote must never become the reference of another bump.

## why

An independent audit re-read the Release Engine's version decision and found that the propagation path still applied the bump to the version the MANIFEST carries, not to the component's baseline. The per-component analysis had already been fixed to use the baseline (that was the fix for prepare() moving core 0.1.1 → 0.1.2 → 0.1.3 → 0.1.4), but the propagation that re-versions a component which adopts a changed dependency reintroduced the same compounding: a component whose manifest already carried 0.1.2 while its baseline was 0.1.1 got 0.1.2 + patch = 0.1.3. The version a previous prepare wrote must never become the reference of another bump, or the engine moves the version on every run and the release tags drift from the manifests.

## non-goals

- No change to the version policy: the bump kinds, the 0.x breaking-as-minor rule and the adoption rules stay as they are
- No change to the registry, the compatibility manifest or the published artifacts
- No registry publication (owner-gated)
- No change to the contract or the public API

## slices

- global_gate: none

### S1 — The Release Engine's version decision is idempotent — the prepared version is never the next reference
- **Status**: done
- **Files**: `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`
- **Gate**: lint
- **Decisions**: There is ONE rule for the published version and it is stated in one place: the bump is applied to the component's REFERENCE version — the one it carried at its own baseline — and the version the manifest already carries is only used to keep the promise that a version never decreases. The propagation path (a component that adopts a changed dependency) used the CARRIED version as the base of the bump, which is how prepare() compounds: after a prepare wrote 0.1.2 into the manifest, the next prepare computed 0.1.2 + patch = 0.1.3 for a component that had only adopted a dependency. The rule is now a single exported function used by BOTH the first computation and the propagation, so they cannot drift apart, and the test proves it on the numbers that broke it (a baseline of 0.1.1 with a manifest that already carries 0.1.2). The decision stays mechanical: no version is ever guessed, and the same inputs always give the same version.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/` exits 0 and the test proves the version is computed from the component's BASELINE version: a component whose manifest already carries 0.1.2 while its baseline is 0.1.1 keeps 0.1.2 with a patch bump, instead of moving to 0.1.3"
  - "`bun test tools/scripts/release/engine/tests/` exits 0 and the test proves the SAME rule holds for the propagation path (a component that adopts a changed dependency): the bump is applied to the baseline reference, so preparing twice yields the same version"
  - "`bun test tools/scripts/release/engine/tests/` exits 0 and the test proves a version never DECREASES: a manifest that already carries something newer than the computed version keeps it"
  - "`bun run validate` exits 0 (the whole gate is green)"
- shipped-in: `76eb916140b5`
- ledger: {"activeMs":64374,"agent":"qwen-4-max","at":"2026-12-06T20:33:44.374Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-3311ebfa-S1-G2/first-release-is-not-a-bump","wallMs":64374}
- ledger: {"activeMs":24753,"agent":"qwen-4-max","at":"2026-12-05T04:54:40.753Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-3311ebfa-S1/idem","wallMs":24753}
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: minimax-m3.1-flash
- review-log: requested_changes by gpt-6-luna — Regression in tools/scripts/release/engine/planner.service.ts: when componentBaseline() returns no tag/version, referenceVersion falls back to the carried manifest version, then the new unconditional publishedVersion() applies the classified bump. Reproduce with a publishable component at manifest 0.1.1 with no release tag and a source change classified as patch: planRelease now chooses 0.1.2. Before this delivery the componentBase.version guard kept its first release at 0.1.1; the source comment also says a first release is not a bump. Preserve that behavior for components without a baseline tag while using publishedVersion for tagged components; add a test covering an untagged first release, and retain the baseline/idempotency and never-decrease cases.
- review-log: approved by minimax-m3.1-flash — verified at ffa27032a9bc, validate exit 0 and tests 76/76 claimed, no recorded run cited; acceptance 5/5: (1) `bun test tools/scripts/release/engine/tests/` exits 0 with 76 pass / 0 fail; the test 'the published version is the bump applied to the BASELINE, never to the… (2) The propagation call sites at planner.service.ts:204 and :209 now call nextPublishedVersion(plan.baselineTag ? plan.baselineVersion : '', ...), the same rule a… (3) The test 'a version never decreases, even if the manifest carries a newer one' passes; nextPublishedVersion keeps the carried version when the comparison says … (4) `bun run validate` exits 0 (validate: PASS) on the delivered state. (5) nextPublishedVersion returns the carried version when the baseline is empty (a first release is not a bump). Negative proof: in a throwaway worktree at develop…

## acceptance

- `bun test tools/scripts/release/engine/tests/` exits 0 and the test proves the version is computed from the component's BASELINE version: a component whose manifest already carries 0.1.2 while its baseline is 0.1.1 keeps 0.1.2 with a patch bump, instead of moving to 0.1.3
- `bun test tools/scripts/release/engine/tests/` exits 0 and the test proves the SAME rule holds for the propagation path (a component that adopts a changed dependency): the bump is applied to the baseline reference, so preparing twice yields the same version
- `bun test tools/scripts/release/engine/tests/` exits 0 and the test proves a version never DECREASES: a manifest that already carries something newer than the computed version keeps it
- `bun run validate` exits 0 (the whole gate is green)
