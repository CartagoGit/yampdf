---
id: x-1f851a20
title: "x-0e843c2e S1 follow-up: Qualify and reconcile the stale alpha alias with protected npm OIDC"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
follows: x-0e843c2e S1
---

# x-1f851a20 — x-0e843c2e S1 follow-up: Qualify and reconcile the stale alpha alias with protected npm OIDC

## goal

Meet the criteria gpt-5.6-luna found unmet in x-0e843c2e S1:

- After the guarded workflow is certified on main, verify public tags with `npm dist-tag ls yampdf` and verify the exact historical version remains obtainable by explicit version while latest and prealpha still point at the verified package.: Public verification is not complete: npm dist-tag ls yampdf currently reports alpha: 0.14.0-alpha.1, latest/prealpha: 0.18.4. The guarded workflow has not yet been certified/run on main to retire alpha, and no public explicit-version verification receipt was recorded. After the exact certified main workflow runs, record npm dist-tag ls and npm view yampdf@0.14.0-alpha.1 version (or equivalent) evidence, then resubmit.

## why

The review of x-0e843c2e S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-0e843c2e: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Qualify and reconcile the stale alpha alias with protected npm OIDC
- **Status**: review
- **Files**: `docs/delendai/evidence/git-release-0.55.0.md`
- **Gate**: type
- **Decisions**: Reuse the canonical publish-npm workflow and protected environment. Require a live certified pre-alpha release, the exact observed alpha target, and matching verified latest and prealpha aliases before allowing removal. If the alias has drifted or the lifecycle advanced, refuse the write. Preserve the existing normal publish path and immutable tarball.
- acceptance:
  - "Record the exact successful `gh run view 52380723484` maintenance run and verify the anonymous npm dist-tags and explicit historical tarball integrity, including the SHA-256 of the current public version against the recorded receipt."
- shipped-in: `c546580afbac`
- ledger: {"activeMs":138371,"agent":"gpt-6.2-sol","at":"2026-12-29T02:36:48.371Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1f851a20-S1/x-0e843c2e-s1-follow-up-qualify-and-reconcile","wallMs":138371}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Record the exact successful `gh run view 52380723484` maintenance run and verify the anonymous npm dist-tags and explicit historical tarball integrity, including the SHA-256 of the current public version against the recorded receipt.
