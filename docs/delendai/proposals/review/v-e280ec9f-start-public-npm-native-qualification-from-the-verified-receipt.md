---
id: v-e280ec9f
title: "Start public npm native qualification from the verified receipt"
kind: perf
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T05:43:34.046Z
---

# v-e280ec9f — Start public npm native qualification from the verified receipt

## goal

Start the five-target public npm native proof when develop records a newly verified npm receipt and reject ineligible runs before starting any native runner.

## why

Run 52457463776 started all five runners before the exact public receipt was on develop. Every cell failed before installing. After receipt c7bcfed8a, run 52458455368 could start qualification. The release already has a verified Docker receipt that can identify the exact readiness transition mechanically.

## non-goals

- Changing npm publication, the required Linux Docker consumer receipt, native renderer coverage, supported platforms or versions.

## slices

- global_gate: none

### S1 — Admit exactly one new verified npm receipt before matrix setup
- **Status**: review
- **Files**: `.github/workflows/public-npm-consumer.yml`, `tools/scripts/package/public-npm-native-proof.script.ts`, `tools/scripts/package/public-npm-native-proof.spec.ts`, `new:tools/scripts/package/public-npm-native-admission.service.ts`, `new:tools/scripts/package/public-npm-native-admission.spec.ts`, `tools/scripts/package/public-npm-hosted-proof.script.ts`, `tools/scripts/package/public-npm-hosted-proof.spec.ts`
- **Gate**: type
- **Decisions**: Restrict the automatic trigger to develops receipt ledger changes. Use a single lightweight read-only admission job and the existing exact receipt and annotated tag checks. Compare the selected version and release identity before and after the push. Require the exact new receipt with a verified ordinary consumer proof, skip unrelated registry changes and repository-only releases, and preserve explicit manual reruns. Continue to verify every public tarball, worker and render on each admitted native runner. Separate automatic and manual run identities in concurrency accounting if their trigger metadata differs.
- acceptance:
  - "Run `bun test tools/scripts/package/public-npm-native-proof.spec.ts tools/scripts/package/public-npm-native-admission.spec.ts`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`. Test the observed publish-before-receipt ordering, same receipt replay, other registry receipts, project-only releases reusing the npm version, and a valid new npm receipt."
  - "Use `gh run view` to verify that an ineligible event starts no native runners and that the next ordinary receipt runs the same five targets and uploads the same evidence as an admitted manual dispatch."
- shipped-in: `203d16076034`
- ledger: {"activeMs":371545,"agent":"gpt-6.2-sol","at":"2026-12-29T05:53:39.545Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-e280ec9f-S1/start-public-npm-native-qualification-from-the","wallMs":371545}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/public-npm-native-proof.spec.ts,tools/scripts/package/public-npm-native-admission.spec.ts @be1cd61

## acceptance

- Run `bun test tools/scripts/package/public-npm-native-proof.spec.ts tools/scripts/package/public-npm-native-admission.spec.ts`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck` and `bun run validate`. Test the observed publish-before-receipt ordering, same receipt replay, other registry receipts, project-only releases reusing the npm version, and a valid new npm receipt.
- Use `gh run view` to verify that an ineligible event starts no native runners and that the next ordinary receipt runs the same five targets and uploads the same evidence as an admitted manual dispatch.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T05:43:42.656Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-e280ec9f-all/work"}
