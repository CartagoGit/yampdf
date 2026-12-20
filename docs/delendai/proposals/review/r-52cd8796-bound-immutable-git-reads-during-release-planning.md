---
id: r-52cd8796
title: "Bound immutable Git reads during release planning"
kind: refactor
status: review
type: proposal
track: quality
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T14:37:01.820Z
---

# r-52cd8796 — Bound immutable Git reads during release planning

## goal

Reduce release planner subprocess overhead by reusing bounded immutable Git tree and blob reads without changing historical release decisions.

## why

A committed-source plan run took 47.54 seconds and spawned 1,053 execve calls; repeated ls-tree and show reads dominate planner fingerprint analysis.

## non-goals

- No release-state, provider, working-tree, or cross-process cache
- No changes to release versioning, tag planning, PHP alias behavior, or publication
- No external registry, tag, or deployment writes

## slices

- global_gate: none

### S1 — S1
- **Status**: review
- **Files**: `tools/scripts/release/engine/git.helper.ts`, `tools/scripts/release/engine/fingerprint.service.ts`, `new:tools/scripts/release/engine/tests/git.helper.spec.ts`, `tools/scripts/release/engine/tests/engine.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/git.helper.spec.ts` proves bounded one-process caching of successful revision/path reads, deterministic hit/miss diagnostics, exact list ordering, and unchanged missing/error semantics."
  - "`bun test tools/scripts/release/engine/tests/engine.spec.ts` proves fingerprint outputs are byte-identical for current and historical revisions, including malformed, missing, and out-of-root reads."
  - "`bun run typecheck` and `bun run validate` pass, and the recorded release-plan receipt compares Git child-process counts before and after without asserting a hard wall-time guarantee."
- ledger: {"activeMs":1054553,"agent":"gpt-6.2-sol","at":"2026-12-20T20:12:31.553Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/r-52cd8796-S1/bound-immutable-git-reads-during-release","wallMs":1054553}
- shipped-in: `f7d3dfaf8c46`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/git.helper.spec.ts @6c47882
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/engine.spec.ts @6c47882

## acceptance

- `bun test tools/scripts/release/engine/tests/git.helper.spec.ts` proves bounded one-process caching of successful revision/path reads, deterministic hit/miss diagnostics, exact list ordering, and unchanged missing/error semantics.
- `bun test tools/scripts/release/engine/tests/engine.spec.ts` proves fingerprint outputs are byte-identical for current and historical revisions, including malformed, missing, and out-of-root reads.
- `bun run typecheck` and `bun run validate` pass, and the recorded release-plan receipt compares Git child-process counts before and after without asserting a hard wall-time guarantee.
