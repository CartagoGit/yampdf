---
id: f-632ed379
title: "Project README and binding agent policies"
kind: feat
status: review
type: proposal
track: foundation
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T00:13:28.890Z
last-transition-id: ac483887-b52c-4efe-84ee-c0ee223e592b
last-correlation-id: ac483887-b52c-4efe-84ee-c0ee223e592b
last-transition-from: in-progress
last-transition-at: 2026-12-03T00:39:38.379Z
shipped-in:
  - "e6ce5bbce67b"
  - "8c2c52f4c300"
---

# f-632ed379 — Project README and binding agent policies

## goal

Publish the root README in the visual style of api-source-tanit using local branding assets (assets/branding/), and record the binding project obligations in the agent instruction files plus a working validate gate.

## why

The repo has planning docs and branding but no README, no develop branch policy written down, and no runnable validation gate, so agents cannot present the project nor land certified work. The user ordered: README first, develop as the integration branch forever, releases only via validated PR develop->main with tags on main and develop rehydration, one reusable Docker toolbox image, i18n+theming UX with brand-color primary theme, and all of this binding for every agent.

## non-goals

- No product code or S0 spike implementation in this proposal
- No changes to the neighboring api-source-tanit project
- No new branding artwork; existing assets/branding files are used as-is
- No publishing of packages or licenses changes

## slices

- global_gate: none

### S1 — Root README with branding
- **Status**: done
- **Files**: `new:README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 and checks README brand asset links"
- shipped-in: `e6ce5bbce67b`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at e6ce5bbce67b, validate exit 0 and tests 16/16 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer ran bun run validate in review worktree at develop head: PASS exit 0; output shows 'ok README references assets/branding/banner.png' and 'ok README re… — Independent peer review APPROVE (Explore subagent). Honest pre-alpha status verified, branding canon documented.

### S2 — Binding workflow and UX obligations for agents + validate gate
- **Status**: done
- **Files**: `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `new:docs/delendai/PROJECT-POLICY.md`, `delendai.config.json`, `new:package.json`, `new:scripts/validate.mjs`, `new:.gitignore`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 on the merged worktree"
- shipped-in: `e6ce5bbce67b`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 8c2c52f4c300, validate exit 0 and tests 16/16 claimed, no recorded run cited; acceptance 1/1: (1) Reviewer ran bun run validate in its review worktree merged with develop head: PASS exit 0, all 16 checks ok (structure, README links, config branches, proposa… — Independent peer review APPROVE (Explore subagent): PROJECT-POLICY covers branch/release chain, single Docker toolbox, i18n+theming with brand palette; agent files consistent; gate declared in validationMatrix.

## acceptance

- `bun run validate` exits 0 and checks README brand asset links
- `bun run validate` exits 0 on the merged worktree
