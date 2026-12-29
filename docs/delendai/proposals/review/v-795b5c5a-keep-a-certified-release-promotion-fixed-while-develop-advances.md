---
id: v-795b5c5a
title: "Keep a certified release promotion fixed while develop advances"
kind: perf
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T08:51:50.572Z
---

# v-795b5c5a — Keep a certified release promotion fixed while develop advances

## goal

Measure and design an exact immutable release candidate promotion that lets development and independent reviews continue.

## why

The release qualification ledger now pins component identities, but the GitHub promotion still requires the latest origin/develop SHA as its PR head. A proposal-only merge can replace a pending develop run or change the PR head during checks. In the 0.59.0 rehearsal, pending develop runs 52484621968 and 52484716578 were cancelled as newer commits arrived. Preserve exact certification and eliminate moving-head recertification.

## non-goals

- No production deployment, registry upload, branch protection bypass, direct main writes, or retroactive change to a previously certified promotion. This slice is design and empirical rehearsal only.

## slices

- global_gate: none

### S1 — Rehearse a fixed candidate and document exact evidence invariants
- **Status**: review
- **Files**: `docs/versioning.md`
- **Gate**: type
- **Decisions**: Evaluate a single temporary release ref created from a successfully certified develop candidate, allowing normal develop merges. Model exact candidate, PR merge, source ancestry, fresh main and registry scope as mandatory invariants. Require automatic ref and control worktree cleanup after merge or safe abort. Compare against keeping the current direct develop PR and look for existing DelendAI support before implementing a parallel mechanism. Obtain independent review of any required policy and workflow migration before activation.
- acceptance:
  - "Use `gh run view` and a disposable Git fixture to reproduce pending develop certification cancellation, moving-head promotion, and the proposed fixed candidate with an unrelated later develop merge."
  - "Run `bun run validate` and record a policy-compatible migration plan, threat and failure cases, exact inputs/outputs and cleanup steps. Verify all candidate and main protection checks remain required and no production or registry action occurs."
- shipped-in: `958122ccccd0`
- ledger: {"activeMs":331844,"agent":"gpt-6-luna","at":"2026-12-29T09:01:52.844Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/v-795b5c5a-S1/keep-a-certified-release-promotion-fixed-while","wallMs":331844}
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- Use `gh run view` and a disposable Git fixture to reproduce pending develop certification cancellation, moving-head promotion, and the proposed fixed candidate with an unrelated later develop merge.
- Run `bun run validate` and record a policy-compatible migration plan, threat and failure cases, exact inputs/outputs and cleanup steps. Verify all candidate and main protection checks remain required and no production or registry action occurs.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T08:51:58.355Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-795b5c5a-all/work"}
