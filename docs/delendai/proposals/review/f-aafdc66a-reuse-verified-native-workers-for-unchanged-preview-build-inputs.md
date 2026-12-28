---
id: f-aafdc66a
title: "Reuse verified native workers for unchanged Preview build inputs"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T12:21:05.587Z
---

# f-aafdc66a — Reuse verified native workers for unchanged Preview build inputs

## goal

Avoid rebuilding all eight native workers when an exact prior certified artifact matches the current native build inputs. Keep the current release SDK preparation and actual Browser Preview tests on the new certified commit.

## why

The artifact SHA-256s from successful worker assembly in runs 52281923602 and 52290787863 bind eight byte-identical platform binaries for core 0.17.3. The second release rebuilt all of them after a Downloads-only patch.

## non-goals

- Reusing stale browser test results, weakening runtime or asset verification, rewriting the original worker build receipts, writing to a package registry or attaching old bytes to a release as a new build.

## slices

- global_gate: none

### S1 — Admit reusable native workers using exact source and artifact evidence
- **Status**: review
- **Files**: `tools/scripts/package/preview-sdk-proof.service.ts`, `tools/scripts/package/preview-sdk-proof-receipt.spec.ts`, `tools/scripts/package/preview-sdk-proof-gate.service.ts`, `tools/scripts/release/engine/registry-workflow-artifact.service.ts`
- **Gate**: type
- **Decisions**: Bind a bounded prior successful workflow and attempt to the prior certified promotion and authenticated GitHub artifact digest. Require equal build-input identities for every target, including worker source, locked graph, toolchains, full target definitions and build flags. Check all assets, notices and original receipts; carry their original tag and build revision alongside current release admission. Fail closed on any unverifiable input, incomplete asset set or restored build from a different target or revision.
- acceptance:
  - "Run `bun test tools/scripts/package/preview-sdk-proof-receipt.spec.ts` with exact reusable inputs, mismatched source, lockfile, toolchain, changed hashes, unrelated or failing attempts and expired artifacts."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `85d0f64b1a4f`
- ledger: {"activeMs":499042,"agent":"gpt-6.2-sol","at":"2026-12-28T12:33:44.042Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-aafdc66a-S1/reuse-verified-native-workers-for-unchanged","wallMs":499042}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/preview-sdk-proof-receipt.spec.ts @fc0d120

### S2 — Choose reuse or a full worker build before exact packaged Preview tests
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/package/preview-sdk-proof.script.ts`, `tools/scripts/package/preview-sdk-proof-gate.service.ts`, `tools/scripts/package/preview-sdk-proof.service.ts`, `tools/scripts/package/preview-sdk-proof-receipt.spec.ts`, `tools/scripts/package/registry-candidate.script.ts`
- **Gate**: type
- **Decisions**: Keep first-use and changed native inputs on the existing fresh-worker path. If an exact prior artifact is available and admitted, reuse the verified archive in the workflow and preserve its build provenance. Verify the current tag and promotion, SDK archives and Browser Preview run separately. Treat missing or rejected retained evidence as a fresh build, with no permissive shortcut.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts` to cover fresh, reused, missing and rejected worker paths without guard bypass."
  - "Run `bun run validate` and verify in the hosted rehearsal that reuse preserves both the build identities and real current-release SDK and Preview checks."
- shipped-in: `b12077a2a75e`
- ledger: {"activeMs":673476,"agent":"gpt-6.2-sol","at":"2026-12-28T12:46:12.476Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-aafdc66a-S2/reuse-verified-native-workers-for-unchanged","wallMs":673476}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/release_gates.spec.ts @b12077a

## acceptance

- Run `bun test tools/scripts/package/preview-sdk-proof-receipt.spec.ts` with exact reusable inputs, mismatched source, lockfile, toolchain, changed hashes, unrelated or failing attempts and expired artifacts.
- Run `bun run typecheck` and `bun run validate`.
- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts` to cover fresh, reused, missing and rejected worker paths without guard bypass.
- Run `bun run validate` and verify in the hosted rehearsal that reuse preserves both the build identities and real current-release SDK and Preview checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T12:21:12.307Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-aafdc66a-all/work"}
