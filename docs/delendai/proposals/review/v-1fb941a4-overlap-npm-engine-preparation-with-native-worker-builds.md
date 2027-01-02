---
id: v-1fb941a4
title: "Overlap npm engine preparation with native worker builds"
kind: perf
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T05:15:09.220Z
---

# v-1fb941a4 — Overlap npm engine preparation with native worker builds

## goal

Remove a repeated engine-manager compilation from the critical path of an exact npm release.

## why

In successful npm publication 52322678962 the candidate rebuilt the engine manager for 75 seconds after the worker matrix completed. Its Linux x64 glibc worker finished at 15:12:02Z, while the macOS x64 worker finished at 15:18:12Z. On current publication 52453410168 Linux x64 again completed before the other platforms. Existing Preview reuse proposals address a later build, not the initial npm candidate build. Measure end-to-end effects on the four-slot matrix as the new link and upload may delay another cell.

## non-goals

- Changing worker coverage, publisher authorization, platform preferences, number of runners, historical cold fallback, registry metadata, or the real production fingerprint of npm. The staged engine manager is an expiring Actions artifact, not a release asset.

## slices

- global_gate: none

### S1 — Reuse the exact engine manager from the existing npm worker run
- **Status**: review
- **Files**: `.github/workflows/publish-npm.yml`, `.github/workflows/worker-artifacts.yml`, `.github/workflows/registry-candidate.yml`, `tools/scripts/package/prepare-preview-npm-candidate.script.ts`, `tools/scripts/package/prepare-npm-candidate.spec.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `tools/scripts/package/registry-candidate.spec.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Opt in exclusively from the canonical protected npm workflow. Build yampdf-engine with the exact existing Linux x64 glibc worker job using its locked offline Cargo target and reuse the proven staged-engine executor. Bind the regular engine binary and its digest to release source, promotion, project tag, run and attempt. Give the artifact a distinct name outside worker assembly selection. The candidate must still wait for successful native worker assembly and public attachment, verify all exact worker assets, provision/verify the pinned Chromium engine, produce the immutable receipt and pass the packaged Preview and protected OIDC gates. Keep ordinary preparation and historical cold workflows otherwise identical. Partial GitHub retries that keep worker jobs from an earlier attempt fail closed at the engine artifact boundary. When its eligibility checks pass, release npm-retry dispatches a fresh exact publish-npm.yml run with the certified project and component tags and their promotion. Hosted timing, matrix scheduling, packaged Preview receipts and byte comparison remain pending until the next eligible certified npm release.
- acceptance:
  - "Run `bun test tools/scripts/package/prepare-npm-candidate.spec.ts tools/scripts/package/registry-candidate.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`. Reject noncanonical caller, cross-run or cross-attempt artifact, wrong git revision, missing target and bad engine digest."
  - "Run `bun tools/scripts/release/engine/plan.script.ts --json` on the committed candidate and confirm workflow-only edits do not create an npm version. Use `gh run view` to compare exact receipts, packaged Preview coverage, matrix scheduling and total hosted time with 52322678962. Confirm the already-built engine removes only the duplicate candidate compilation and the package content remains identical for the same certified inputs."
- shipped-in: `50c8b25fb546`
- ledger: {"activeMs":442783,"agent":"gpt-6.2-sol","at":"2026-12-29T05:52:08.783Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-1fb941a4-S1/overlap-npm-engine-preparation-with-native","wallMs":442783}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/prepare-npm-candidate.spec.ts,tools/scripts/package/registry-candidate.spec.ts,tools/scripts/package/registry-publication-workflows.spec.ts @0234a63

## acceptance

- Run `bun test tools/scripts/package/prepare-npm-candidate.spec.ts tools/scripts/package/registry-candidate.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`. Reject noncanonical caller, cross-run or cross-attempt artifact, wrong git revision, missing target and bad engine digest.
- Run `bun tools/scripts/release/engine/plan.script.ts --json` on the committed candidate and confirm workflow-only edits do not create an npm version. Use `gh run view` to compare exact receipts, packaged Preview coverage, matrix scheduling and total hosted time with 52322678962. Confirm the already-built engine removes only the duplicate candidate compilation and the package content remains identical for the same certified inputs.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T05:15:17.626Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-1fb941a4-all/work"}
