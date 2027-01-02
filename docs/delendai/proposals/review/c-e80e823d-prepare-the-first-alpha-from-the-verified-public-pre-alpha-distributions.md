---
id: c-e80e823d
title: "Prepare the first alpha from the verified public pre-alpha distributions"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T16:27:44.013Z
---

# c-e80e823d — Prepare the first alpha from the verified public pre-alpha distributions

## goal

Promote the lifecycle to alpha using the ten public consumer proofs for v0.59.0 and the release engine. Include the pre-alpha history and the evidence required before beta.

## why

Each of the ten public packages now has a verified install, real PDF output and documentation proof. Use the fixed admission target while independent work continues.

## non-goals

- No beta or production claims, manual version assignments, unverified native platform claims or direct registry writes.

## slices

- global_gate: none

### S1 — Prepare the certified first alpha and its release narrative
- **Status**: review
- **Files**: `releases/policy.json`, `releases/state.json`, `releases/compatibility.json`, `package.json`, `README.md`, `CHANGELOG.md`
- **Gate**: type
- **Decisions**: Check the frozen lifecycle evidence first. Change the lifecycle policy once. Prepare all affected manifests, locks and notes with the engine, check idempotence and the next-stage roadmap. Keep independent package identities and all protected certification requirements.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --prerelease=alpha --dry-run --json` against the prepared commit and verify no outstanding component changes."
  - "Run `bun run validate` and verify the alpha distribution gate on the prepared commit. Confirm the pre-alpha history and beta roadmap are included in the release notes."
- shipped-in: `61ed5509735a`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --prerelease=alpha --dry-run --json` against the prepared commit and verify no outstanding component changes.
- Run `bun run validate` and verify the alpha distribution gate on the prepared commit. Confirm the pre-alpha history and beta roadmap are included in the release notes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":358452,"agent":"gpt-6.3-astra","at":"2026-12-29T16:27:54.768Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-e80e823d-all/first-alpha-release","wallMs":358452}
