---
id: x-38157401
title: "Use the public worker manifest as native npm release evidence"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T05:58:53.235Z
shipped-in:
  - "d2b7dc14b8ce"
---

# x-38157401 — Use the public worker manifest as native npm release evidence

## goal

Avoid repeating an anonymous GitHub Releases metadata request on every native public npm runner when the official public worker manifest already identifies that project release.

## why

The macOS Intel lane in run 52458455368 and the macOS ARM lane in run 52460230262 failed at the GitHub Releases API metadata call before reaching npm. The direct official manifest is already downloaded anonymously and compared against the exact manifest shipped in the npm package. The new read-only admission works but the redundant REST query still interrupts the matrix.

## non-goals

- Changing protected publishing, adding credentials to the public consumer, loosening package or asset verification, or forcing a new package version.

## slices

- global_gate: none

### S1 — Verify the public exact worker manifest once per runner and retain the independent release check for project-only tags
- **Status**: done
- **Files**: `tools/scripts/package/public-npm-native-proof.script.ts`, `tools/scripts/package/public-npm-native-proof.spec.ts`
- **Gate**: type
- **Decisions**: Use the existing bounded anonymous official asset reader. Require its tag and worker commit to match the receipt before starting installation, then compare the installed manifest and every relevant asset as before. When an active project release reuses a previous npm worker tag, retain the separate exact non-draft project release metadata check. Keep annotated Git identity, public npm checksum and worker/browser/renderer proofs intact.
- acceptance:
  - "Run `bun test tools/scripts/package/public-npm-native-proof.spec.ts tools/scripts/package/public-npm-native-admission.spec.ts tools/scripts/package/public-npm-hosted-proof.spec.ts`, `bun run typecheck` and `bun run validate`. Require the actual public asset, reject tag and revision drift, and preserve the separate metadata check for an active project release using an earlier worker."
  - "Run `gh run view` for one read-only public npm matrix against v0.58.0 and verify all native receipts with `bun tools/scripts/package/public-npm-hosted-proof.script.ts`. Preserve the two original failed attempts as baseline evidence."
- shipped-in: `d2b7dc14b8ce`
- ledger: {"activeMs":136195,"agent":"gpt-6.2-sol","at":"2026-12-29T06:05:11.195Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-38157401-S1/use-the-public-worker-manifest-as-native-npm","wallMs":136195}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/public-npm-native-proof.spec.ts,tools/scripts/package/public-npm-native-admission.spec.ts,tools/scripts/package/public-npm-hosted-proof.spec.ts @52483e7
- review-log: approved by gpt-6-luna — verified at d2b7dc14b8ce, validate exit 0 and tests 16/16 claimed, no recorded run cited; acceptance 2/2: (1) On exact review unit for d2b7dc14b8ce, bun test passed 16/16 with 109 expectations; bun run typecheck and bun run validate exited 0. Unit tests cover unavailab… (2) gh run view confirmed 52461569199 attempt 1 completed successfully on exact develop head 7dc28811608f062d94d76b8a94bea6f38a3a5570. The exact hosted-proof scrip… — Reviewed exact implementation d2b7dc14b8ce and integration 7dc28811608f062d94d76b8a94bea6f38a3a5570. The scoped Bun tests passed 16/16 (109 expectations); typecheck and validate passed. The anonymous official worker manifest is checked before install, and tag plus revision must match the receipt. The active project release metadata check remains when projectTag differs from workerTag. I independently ran the hosted proof script for v0.58.0 / run 52461569199 attempt 1; it verified all five exact native artifacts and receipts as complete. Read-only inspection of attempts 1 for runs 52458455368 and 52460230262 confirmed the two original macOS failures were the redundant Releases metadata request.

## acceptance

- Run `bun test tools/scripts/package/public-npm-native-proof.spec.ts tools/scripts/package/public-npm-native-admission.spec.ts tools/scripts/package/public-npm-hosted-proof.spec.ts`, `bun run typecheck` and `bun run validate`. Require the actual public asset, reject tag and revision drift, and preserve the separate metadata check for an active project release using an earlier worker.
- Run `gh run view` for one read-only public npm matrix against v0.58.0 and verify all native receipts with `bun tools/scripts/package/public-npm-hosted-proof.script.ts`. Preserve the two original failed attempts as baseline evidence.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T05:59:05.365Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-38157401-all/work"}
