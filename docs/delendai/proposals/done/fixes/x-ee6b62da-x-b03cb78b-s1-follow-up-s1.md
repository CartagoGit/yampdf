---
id: x-ee6b62da
title: "x-b03cb78b S1 follow-up: S1"
kind: fix
status: done
type: proposal
track: pdf
date: 2026-12-14
follows: x-b03cb78b S1
shipped-in:
  - "cd3f692c6e95513783b870eda0219187a645ece6"
---

# x-ee6b62da — x-b03cb78b S1 follow-up: S1

## goal

Meet the criteria mai-code-2-flash found unmet in x-b03cb78b S1:

- `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` derives version, compatibility, autoload and technical-tag expectations from the actual binding manifest in a network-disabled Docker fixture; `bun run validate` passes and docs link Packagist submission without presenting the static feed as deployed.: The Composer root spec passes on rerun (1/1,14 expect, exit0 in4.41s) and the candidate docs distinguish operator-only feed rehearsal and link Packagist submission; the static feed is not presented as deployed. However bun run validate exits1 at candidate1c94e667b168 and at the later checkout because apps/external-mcp is missing package.json, so the declared validate portion is unmet. The candidate diff is docs/distribution.md plus the existing spec behavior; the app-metadata blocker is outside slice Files.

## why

The review of x-b03cb78b S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-b03cb78b: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — S1
- **Status**: done
- **Files**: `tools/scripts/package/composer-root-compatibility.spec.ts`, `docs/distribution.md`, `README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` derives version, compatibility, autoload and technical-tag expectations from the actual binding manifest in a network-disabled Docker fixture; `bun run validate` passes and docs link Packagist submission without presenting the static feed as deployed. — proven by tools/scripts/package/composer-root-compatibility.spec.ts"
- shipped-in: `cd3f692c6e95`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at cd3f692c6e95, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Verified cd3f692c6e95513783b870eda0219187a645ece6: standalone Bun test passed 1/1 with 14 expect() calls through Docker --network none; bun run validate exited… — Reviewed the first-parent delivery diff and current release ledger/worktree metadata: root yampdf/yampdf manifest and PHP component manifest are distinct; component 0.10.7 and project v0.29.0 remain separate; apps/external-mcp/package.json exists; guide submits https://github.com/CartagoGit/yampdf and confines the static feed to operator rehearsal.

## acceptance

- `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` derives version, compatibility, autoload and technical-tag expectations from the actual binding manifest in a network-disabled Docker fixture; `bun run validate` passes and docs link Packagist submission without presenting the static feed as deployed.
