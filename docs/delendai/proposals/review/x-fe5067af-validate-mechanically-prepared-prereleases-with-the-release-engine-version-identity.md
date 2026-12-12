---
id: x-fe5067af
title: "Validate mechanically prepared prereleases with the Release Engine version identity"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T17:32:10.719Z
---

# x-fe5067af — Validate mechanically prepared prereleases with the Release Engine version identity

## goal

Make the normal repository gate validate the versions and changelogs produced by exact alpha and beta preparation, preserving component, manifest and compatibility consistency checks.

## why

A detached rehearsal on 2026-12-12 at 09d79899 prepared 0.19.0-alpha.1 and nine components twice with an identical diff. The ordinary validator then rejected 14 entries because it recognizes only plain numeric versions and compares a PEP 440 manifest literally to the canonical ledger. No tags, releases or packages were sent. This is the end-to-end gate follow-up to f-9781e4af.

## non-goals

- Lifecycle promotion and release authorization
- Registry publication
- Relaxing version agreement, dependency checks or registry policy

## slices

- global_gate: none

### S1 — Validate release identity after real candidate preparation
- **Status**: review
- **Files**: `tools/scripts/validate/validate.script.ts`, `tools/scripts/release/engine/tests/engine.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the existing Release Engine parsers and the PEP 440 projection for manifest comparisons. Require the canonical format for the ledger, and preserve the existing registry availability, dependency and manifest agreement checks.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/engine.spec.ts --bail` proves a prepared alpha/beta is accepted when the Python projection is equivalent, and rejects invalid identities and mismatches."
  - "`bun run validate` and `bun run typecheck` pass in the integrated tree; after applying `bun tools/scripts/release/engine/prepare.script.ts --prerelease=alpha` in a disposable exact checkout, the same validate command also passes."
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/engine.spec.ts @a5b398f
- ledger: {"activeMs":92702,"agent":"gpt-6.2-sol","at":"2026-12-12T17:36:41.702Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-fe5067af-S1/validate-mechanically-prepared-prereleases-with","wallMs":92702}
- shipped-in: `06ddd6ff5932`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 fail tools/scripts/release/engine/tests/engine.spec.ts @a5b398f

## acceptance

- `bun test tools/scripts/release/engine/tests/engine.spec.ts --bail` proves a prepared alpha/beta is accepted when the Python projection is equivalent, and rejects invalid identities and mismatches.
- `bun run validate` and `bun run typecheck` pass in the integrated tree; after applying `bun tools/scripts/release/engine/prepare.script.ts --prerelease=alpha` in a disposable exact checkout, the same validate command also passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T17:32:18.176Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-fe5067af-all/work"}
