---
id: c-248b1419
title: "English-only project language rule, planning translation and cache hygiene"
kind: chore
status: done
type: proposal
track: foundation
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T00:47:07.784Z
last-transition-id: f1d56599-1830-44bb-93ce-6affeee6e584
last-correlation-id: f1d56599-1830-44bb-93ce-6affeee6e584
last-transition-from: review
last-transition-at: 2026-12-03T01:18:56.092Z
shipped-in:
  - "54e4a9ac4966"
  - "dce3a84"
---

# c-248b1419 — English-only project language rule, planning translation and cache hygiene

## goal

Make English the mandatory language for every repo artifact (docs, proposals, policies, agent rules, code, commits) with translations as the only exception, translate the existing Spanish project documents to English (keeping Spanish originals only as locale translations where they serve i18n), and stop tracking .cache runtime artifacts that were committed before .gitignore existed.

## why

The owner ordered that everything in the project be written in English (translations excepted) as a binding rule for every agent, and reported that git still detects cache files although .cache is gitignored: those files were committed before the ignore existed, so they must be untracked. Planning docs are currently Spanish-only, which contradicts the new rule.

## non-goals

- No product requirements changes; docs/planning content is translated, not rewritten in scope
- No deletion of planning information; Spanish planning originals move to docs/planning/es/ as translations
- No touching the neighboring api-source-tanit project
- No license decision

## slices

- global_gate: none

### S1 — English-only binding rule in policy, agent files and README
- **Status**: done
- **Files**: `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `docs/delendai/PROJECT-POLICY.md`, `README.md`, `scripts/validate.mjs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 with English-only rule present in policy and agent files"
- shipped-in: `54e4a9ac4966`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 54e4a9ac4966, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer ran bun run validate at develop head 5827352: PASS exit 0 including 4 language checks; grep confirms English rule in all 5 carrier files. — Approved after checking policy §0, agent files and README fully in English; validate green in review worktree.

### S2 — Translate planning docs to English, Spanish originals as locale copies
- **Status**: done
- **Files**: `docs/planning/PLAN.md`, `docs/planning/ROADMAP.md`, `docs/planning/RISK-ADR.md`, `docs/planning/01-product.md`, `docs/planning/02-architecture.md`, `docs/planning/03-api-contract.md`, `docs/planning/04-integrations.md`, `docs/planning/05-runtime-security.md`, `docs/planning/06-quality-ci.md`, `docs/planning/07-preview.md`, `docs/planning/08-sources.md`, `docs/planning/AGENT-PROMPT.md`, `new:docs/planning/es/.gitkeep`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 checking English planning docs exist"
- shipped-in: `54e4a9ac4966`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at dce3a84, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer ran bun run validate at develop head: PASS exit 0; PLAN.md verified fully English with corrected reading-order paths; Spanish originals preserved unde… — Approved: 12 planning docs translated faithfully to English; es copies preserved; support-matrix already English.

### S3 — Untrack committed .cache runtime artifacts
- **Status**: done
- **Files**: `.gitignore`, `del:.cache/delendai/proposals/index.json`, `del:.cache/delendai/state/proposals.sqlite`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`git ls-files .cache` prints nothing after the slice commit"
- shipped-in: `54e4a9ac4966`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 54e4a9ac4966, validate exit 0 and tests 20/20 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer ran git ls-files | grep -c '^.cache' at develop head 5827352 in review worktree: 0 tracked cache files; .gitignore ignores .cache/. — Approved: cache runtime artifacts untracked; git no longer reports them.

## acceptance

- `bun run validate` exits 0 with English-only rule present in policy and agent files
- `bun run validate` exits 0 checking English planning docs exist
- `git ls-files .cache` prints nothing after the slice commit
