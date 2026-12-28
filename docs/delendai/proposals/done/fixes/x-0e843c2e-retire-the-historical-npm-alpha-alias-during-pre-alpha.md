---
id: x-0e843c2e
title: "Retire the historical npm alpha alias during pre-alpha"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T19:41:50.164Z
shipped-in:
  - "4123d3b8cbba"
---

# x-0e843c2e — Retire the historical npm alpha alias during pre-alpha

## goal

Remove the active alpha dist-tag that still points to the historical yampdf 0.14.0-alpha.1 while the certified project is in pre-alpha.

## why

Anonymous npm metadata confirms alpha points to 0.14.0-alpha.1, while prealpha and latest both point to 0.18.4. A channel alias can be removed through the existing trusted publisher without losing pinned installations or changing the immutable tarball.

## non-goals

- Unpublishing or rewriting a package version, publishing a new package, changing lifecycle stage, changing credentials, or deploying Pages.

## slices

- global_gate: none

### S1 — Qualify and reconcile the stale alpha alias with protected npm OIDC
- **Status**: done
- **Files**: `.github/workflows/publish-npm.yml`, `tools/scripts/package/npm-release.script.ts`, `tools/scripts/package/npm-release.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the canonical publish-npm workflow and protected environment. Require a live certified pre-alpha release, the exact observed alpha target, and matching verified latest and prealpha aliases before allowing removal. If the alias has drifted or the lifecycle advanced, refuse the write. Preserve the existing normal publish path and immutable tarball.
- acceptance:
  - "Run `bun test tools/scripts/package/npm-release.spec.ts` for the expected historical target, already absent alias, default channel mismatch, and advanced stages. Run `bun run validate` and the existing workflow audit."
  - "After the guarded workflow is certified on main, verify public tags with `npm dist-tag ls yampdf` and verify the exact historical version remains obtainable by explicit version while latest and prealpha still point at the verified package."
- shipped-in: `4123d3b8cbba`
- ledger: {"activeMs":72439,"agent":"gpt-6.2-sol","at":"2026-12-28T19:47:49.439Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-0e843c2e-S1/retire-the-historical-npm-alpha-alias-during-pre","wallMs":72439}
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- follow-up: x-1f851a20
- criterion-evidence: 1 pass tools/scripts/package/npm-release.spec.ts @3a8cd96
- review-log: requested_changes by gpt-5.6-luna — Unmet: 2: Public verification is not complete: npm dist-tag ls yampdf currently reports alpha: 0.14.0-alpha.1, latest/prealpha: 0.18.4. The guarded workflow has not yet been certified/run on main to retire alpha, and no public explicit-version verification receipt was recorded. After the exact certified main workflow runs, record npm dist-tag ls and npm view yampdf@0.14.0-alpha.1 version (or equivalent) evidence, then resubmit.; unmet: After the guarded workflow is certified on main, verify public tags with `npm dist-tag ls yampdf` and verify the exact historical version remains obtainable by explicit version while latest and prealpha still point at the verified package. => Public verification is not complete: npm dist-tag ls yampdf currently reports alpha: 0.14.0-alpha.1, latest/prealpha: 0.18.4. The guarded workflow has not yet been certified/run on main to retire alpha, and no public explicit-version verification receipt was recorded. After the exact certified main workflow runs, record npm dist-tag ls and npm view yampdf@0.14.0-alpha.1 version (or equivalent) evidence, then resubmit.

## acceptance

- Run `bun test tools/scripts/package/npm-release.spec.ts` for the expected historical target, already absent alias, default channel mismatch, and advanced stages. Run `bun run validate` and the existing workflow audit.
- After the guarded workflow is certified on main, verify public tags with `npm dist-tag ls yampdf` and verify the exact historical version remains obtainable by explicit version while latest and prealpha still point at the verified package.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T19:41:56.714Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-0e843c2e-all/npm-retire-false-alpha-alias"}
