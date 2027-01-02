---
id: x-aed28c7e
title: "Qualify ordinary RubyGems consumers in the public distribution matrix"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T04:45:32.035Z
shipped-in:
  - "b650d5d40dca78f49b492e1e8d9647257425c46a"
---

# x-aed28c7e — Qualify ordinary RubyGems consumers in the public distribution matrix

## goal

Let the release-wide matrix independently certify Ruby on its ordinary public registry once the exact public package receipt is recorded.

## why

Ruby has a protected private candidate and a read-only public consumer, but the public matrix currently rejects every Ruby proof as an unsupported lane. Alpha requires Ruby to be a qualified public channel.

## non-goals

- No RubyGems publication, registry authorization change, new public status for the private gem, or version bump.

## slices

- global_gate: none

### S1 — Bind a live RubyGems consumer to the exact public archive and installed runtime
- **Status**: done
- **Files**: `tools/scripts/package/public-distribution-matrix.script.ts`, `tools/scripts/package/public-distribution-matrix.spec.ts`, `tools/scripts/package/ruby-default-proof.script.ts`, `tools/scripts/package/ruby-registry-candidate.script.ts`, `libs/package-downloads/downloads.registry.ts`, `new:libs/package-downloads/ruby-public-evidence.service.ts`
- **Gate**: type
- **Decisions**: Reuse the existing ordinary RubyGems fetch, offline installation and two-runtime cold/disconnected-warm proof. Require the exact publicArchive digest, RubyGems metadata identity, pinned source, ordinary acquisition, offline install, both rendered output sets and verified teardown. An unlisted Ruby lane remains pending until explicitly qualified for public distribution.
- acceptance:
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts` with Ruby exact public proof, private substitution, wrong source or gem digest, incomplete output and connected warm render."
  - "Run `bun run validate` and verify the current `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.48.0` keeps Ruby outside the public catalog until its exact public receipt exists."
- shipped-in: `f8ada22c0720`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at b650d5d40dca, validate exit 0 and tests 13/13 claimed, no recorded run cited; acceptance 2/2: (1) Reproduced the exact suite: 13/13 passed (373 assertions), including exact public gem receipt entry, private proof and substituted source/hash rejection, incom… (2) bun run validate passed locally. The v0.48.0 plan contains the expected public lanes and no Ruby lane; releases/distribution.json keeps Ruby staged and registr…

## acceptance

- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts` with Ruby exact public proof, private substitution, wrong source or gem digest, incomplete output and connected warm render.
- Run `bun run validate` and verify the current `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.48.0` keeps Ruby outside the public catalog until its exact public receipt exists.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":331051,"agent":"gpt-6.2-sol","at":"2026-12-28T04:45:37.949Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-aed28c7e-all/read-only-ruby-public-consumer-matrix","wallMs":331051}
