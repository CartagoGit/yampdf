---
id: f-58349d84
title: "Generate milestone release notes for the first alpha and beta"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T21:14:54.833Z
---

# f-58349d84 — Generate milestone release notes for the first alpha and beta

## goal

Publish a mechanically generated milestone on the first certified alpha and the first certified beta through the existing GitHub release flow, with the exact previous phase history and the roadmap for the next acceptance gate.

## why

The owner wants the real first alpha marked by its versioned alpha tag and a GitHub Release that summarizes pre-alpha and links its complete history. The first beta must do the same for alpha and explain the remaining path to production.

## non-goals

- Changing the active lifecycle before acceptance, adding a mutable Git alias, copying the entire changelog into a release body, replacing normal component notes, or authorizing any registry upload.

## slices

- global_gate: none

### S1 — Build deterministic first-alpha and first-beta notes from the certified source
- **Status**: review
- **Files**: `docs/planning/ROADMAP.md`, `docs/planning/es/ROADMAP.md`, `tools/scripts/release/engine/changelog-section.service.ts`, `tools/scripts/release/engine/release-notes.service.ts`, `tools/scripts/release/engine/tests/release-notes.spec.ts`
- **Gate**: type
- **Decisions**: Keep the existing minor bump and annotated vX.Y.Z-alpha.1 or vX.Y.Z-beta.1 naming. Detect the real lifecycle transition from the candidate and the verified reachable project release baseline, so neither ordinary prerelease updates nor pre-alpha patches gain milestone text.
Build the completed-phase index from the canonical project changelog and verified tags at the exact source. Link the complete immutable changelog for all entries. Reuse scoped Git history where an exact section is missing. Use sections of the existing English roadmap as the single source for next-stage gates and maintain its Spanish translation.
Pass the same generated project body to the existing annotated-tag and GitHub Release publisher, keeping reciprocal version links and lifecycle admission unchanged.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release-notes.spec.ts` with first alpha, first beta, repeated prerelease, mixed-stage history and ordinary patch fixtures. Verify the versioned tags, previous-phase changelog links, pinned next-stage roadmap, and preservation of component notes."
  - "Run `bun run typecheck` and `bun run validate` and verify the current pre-alpha candidate remains unchanged."
- shipped-in: `d6cc6f415269`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/release-notes.spec.ts @5277193
- ledger: {"activeMs":621304,"agent":"gpt-6.2-sol","at":"2026-12-28T21:54:43.304Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-58349d84-S1/generate-milestone-release-notes-for-the-first","wallMs":1992304}

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release-notes.spec.ts` with first alpha, first beta, repeated prerelease, mixed-stage history and ordinary patch fixtures. Verify the versioned tags, previous-phase changelog links, pinned next-stage roadmap, and preservation of component notes.
- Run `bun run typecheck` and `bun run validate` and verify the current pre-alpha candidate remains unchanged.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T21:15:08.949Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-58349d84-all/lifecycle-milestone-release-notes"}
