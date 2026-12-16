---
id: x-7c630a91
title: "Recover release checks when a concurrent fetch advances a tracking ref"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T16:12:28.675Z
shipped-in:
  - "a48b00754fe2"
---

# x-7c630a91 — Recover release checks when a concurrent fetch advances a tracking ref

## goal

Let the canonical release helper finish exact validation when a concurrent Git fetch wins the update of a remote-tracking ref.

## why

After protected promotion #51, the initial `bun run release finish 0.24.0` failed during the read-only fetch because another fetch had already advanced origin/main from d3f1a691e to 88b8cdd3f. The guarded rerun found that exact remote main SHA and published the intended release successfully. Reproduce the interleaving and recover it without requiring an operator to reissue finish.

## non-goals

- Retrying publication, Git tag pushes, PR merges, or registry writes.
- Accepting a different release candidate or bypassing the clean-tree and certification checks.
- Treating git authentication, network or unknown ref failures as proven concurrent updates.

## slices

- global_gate: none

### S1 — Retry a verified tracking-ref update race before checking exact release identity
- **Status**: done
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`
- **Gate**: type
- **Decisions**: Share one fetch helper across guarded release entry points. Recognize only the Git remote-tracking compare-and-swap failure form and retry the same fetch once. Rebuild candidate identity from successful fetch output using existing gates. Refuse all other errors with their original cause.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` verifies one retry for a concurrent tracking-ref advance, refusal of unrelated fetch failures and preservation of the candidate SHA checks on retry."
  - "`bun run validate` and `bun run typecheck` pass."
- shipped-in: `a48b00754fe2`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at a48b00754fe2, validate exit 0 and tests 42/42 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the g69 review worktree at the tree containing delivery a48b00754fe2 (ancestor of HEAD): exit 0 with 42 pass, 0 fail (157 expect cal… (2) Both ran exactly as declared in the same worktree, exit 0: bun run validate ('validate: PASS') and bun run typecheck. — Delivery a48b00754fe2 verified in the g69 review worktree: all three gates exited 0 on first attempt. The fetchOriginTags helper matches only the git compare-and-swap failure form (refs/remotes/origin/main|develop, 'is at <40hex> but expected <40hex>'), retries the same fetch exactly once, and rethrows every other error with its original cause — one shared fetch helper across the guarded release entry points (finish and open), candidate identity rebuilt from the successful fetch through the existing gates as decided. A failure in files the slice did not touch would not be the slice's; none occurred.

## acceptance

- `bun test tools/scripts/release/engine/tests/release_gates.spec.ts --bail` verifies one retry for a concurrent tracking-ref advance, refusal of unrelated fetch failures and preservation of the candidate SHA checks on retry.
- `bun run validate` and `bun run typecheck` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":168276,"agent":"gpt-6-luna","at":"2026-12-14T16:12:34.282Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-7c630a91-all-G2/release-fetch-race","wallMs":5501276}
