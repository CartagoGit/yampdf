---
id: x-21177930
title: "Keep live Git and npm releases within the configured YamPdf lifecycle"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T01:41:27.954Z
---

# x-21177930 — Keep live Git and npm releases within the configured YamPdf lifecycle

## goal

Keep the active distribution in pre-alpha, preserve historical artifacts, and make the certified pre-alpha release the default npm install.

## why

The release helper allowed a next-stage planning preview to open a live alpha promotion while releases/policy.json still specified pre-alpha. The npm default selector then preferred the alpha tag automatically. The owner confirmed that the project remains pre-alpha. The regular prepare command currently rejects package.json when it carries the published alpha and the pre-alpha baseline deliberately ignores prereleases.

## non-goals

- Change the configured lifecycle stage, delete Git or registry history, republish an existing version or change other registries.
- Remove the release planner's ahead-of-stage rehearsal and packaging previews.
- Bypass protected PR, exact receipt, npm OIDC, or registry hash checks.

## slices

- global_gate: none

### S1 — Check the live release stage and select npm defaults among eligible channels
- **Status**: review
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/planner.service.ts`, `new:tools/scripts/release/engine/lifecycle.helper.ts`, `tools/scripts/release/engine/record-npm.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/release/engine/tests/record-npm.spec.ts`, `tools/scripts/package/npm-release.script.ts`, `tools/scripts/package/npm-release.spec.ts`, `.github/workflows/publish-npm.yml`, `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`
- **Gate**: type
- **Decisions**: Reuse one typed parser and order for the lifecycle in releases/policy.json. Keep rehearsals available but require the certified project version to match its pinned stage before opening a live promotion and before creating live tags or planning an OIDC publication. Source lifecycle from the exact selected Git tree at all publication boundaries. Limit npm latest to eligible channels through the same shared selection function. During pre-alpha ignore a historical alpha dist-tag and an alpha version currently referenced by latest. Keep the existing alpha version, release and archived receipt accessible, and promote the newest verified pre-alpha as default through the next guarded OIDC publication. Use the same eligibility when recording npm observations and selecting a current receipt, while retaining older certified records. Preserve stage advancement, stable preference and no-write idempotence. Allow recovery from the exact published alpha manifest when the annotated historical tag is on the candidate ancestry, the tag carries that project version, and the next planned version is greater. Keep rejecting arbitrary manually entered manifest versions. Mechanically migrate component versions and core requirements through the existing prepare path.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/policy.spec.ts --bail`. Pre-alpha can prepare an alpha rehearsal; live opening and tagging refuse it until a validated policy change advances the stage. An ordinary pre-alpha candidate and matching alpha, beta and production candidates still pass their checks. A historical receipt stays readable."
  - "Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts --bail` for pre-alpha preparation after an already published alpha. The exact annotated ancestor may be normalized to the new plan. Unrelated or untagged project versions are rejected. The default plan remains pre-alpha and dry-run leaves the tree unchanged."
  - "Run `bun test tools/scripts/package/npm-release.spec.ts tools/scripts/release/engine/tests/record-npm.spec.ts --bail`. Test a public alpha marker plus alpha latest while pinned pre-alpha, a new certified pre-alpha selecting its version for latest, and independent initial/existing release records. Verify historic alpha remains in receipt history while the default becomes pre-alpha. Cover eligible beta and stable preferences, stale default/refusal and failed workflow/provenance checks."
  - "Run `bun run typecheck` and `bun run validate`. Keep current release orchestration OIDC-only and preserve the single npm tarball and eight certified native assets."
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/release_gates.spec.ts @bb0a042
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/baseline.spec.ts @bb0a042
- criterion-evidence: 3 pass tools/scripts/package/npm-release.spec.ts @bb0a042
- ledger: {"activeMs":260480,"agent":"gpt-6-luna","at":"2026-12-16T01:52:59.480Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-21177930-S1/keep-live-git-and-npm-releases-within-the","wallMs":260480}
- shipped-in: `67fb1dffa65c`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/release_gates.spec.ts @bb0a042
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/baseline.spec.ts @bb0a042
- criterion-evidence: 3 pass tools/scripts/package/npm-release.spec.ts @bb0a042

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/release/engine/tests/policy.spec.ts --bail`. Pre-alpha can prepare an alpha rehearsal; live opening and tagging refuse it until a validated policy change advances the stage. An ordinary pre-alpha candidate and matching alpha, beta and production candidates still pass their checks. A historical receipt stays readable.
- Run `bun test tools/scripts/release/engine/tests/baseline.spec.ts --bail` for pre-alpha preparation after an already published alpha. The exact annotated ancestor may be normalized to the new plan. Unrelated or untagged project versions are rejected. The default plan remains pre-alpha and dry-run leaves the tree unchanged.
- Run `bun test tools/scripts/package/npm-release.spec.ts tools/scripts/release/engine/tests/record-npm.spec.ts --bail`. Test a public alpha marker plus alpha latest while pinned pre-alpha, a new certified pre-alpha selecting its version for latest, and independent initial/existing release records. Verify historic alpha remains in receipt history while the default becomes pre-alpha. Cover eligible beta and stable preferences, stale default/refusal and failed workflow/provenance checks.
- Run `bun run typecheck` and `bun run validate`. Keep current release orchestration OIDC-only and preserve the single npm tarball and eight certified native assets.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T01:41:34.153Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-21177930-all/work"}
