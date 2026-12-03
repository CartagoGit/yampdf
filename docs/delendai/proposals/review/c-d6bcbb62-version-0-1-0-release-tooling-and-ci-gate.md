---
id: c-d6bcbb62
title: "Version 0.1.0, release tooling and CI gate"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T02:03:39.010Z
shipped-in:
  - "f68acef6cc4f"
last-transition-id: 7f8f9a03-1dd4-42be-ab10-55462f5d4563
last-correlation-id: 7f8f9a03-1dd4-42be-ab10-55462f5d4563
last-transition-from: in-progress
last-transition-at: 2026-12-03T02:22:07.218Z
---

# c-d6bcbb62 — Version 0.1.0, release tooling and CI gate

## goal

Bump the workspace to 0.1.0, add the policy-enforcing release helper and CI validation workflow, fix container user ownership, and record the changelog for the first minor release through PR develop->main.

## why

The owner authorized cutting the first minor once S0 evidence lands and patches afterwards; releases must always follow PROJECT-POLICY section 2 (validated PR develop->main, tag on main only, rehydrate develop). Container runs previously produced root-owned artifacts blocking worktree cleanup.

## non-goals

- No registry publishing
- No product code beyond the S0 spike
- No license change

## slices

- global_gate: none

### S1 — Release tooling, CI, version and ownership fixes
- **Status**: done
- **Files**: `scripts/release.sh`, `.github/workflows/validate.yml`, `CHANGELOG.md`, `package.json`, `scripts/toolbox.sh`, `spike/merge.mjs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with version 0.1.0 declared"
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at f68acef6cc4f, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer ran delendai validate in review worktree: passed true; package.json version 0.1.0 license BSD-3-Clause; release flow exercised for real: PR#1 develop-… — Independent Explore review APPROVE: release.sh enforces policy §2, CI workflow present, changelog coherent, container --user fixes verified.
- shipped-in: `73d730ac154e`

## acceptance

- `bun run validate` exits 0 with version 0.1.0 declared
