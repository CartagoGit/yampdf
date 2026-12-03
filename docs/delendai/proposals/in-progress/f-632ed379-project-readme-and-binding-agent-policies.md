---
id: f-632ed379
title: "Project README and binding agent policies"
kind: feat
status: in-progress
type: proposal
track: foundation
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T00:13:28.890Z
last-transition-id: 30147645-9481-4a8e-9ea7-30a362ba86ad
last-correlation-id: 30147645-9481-4a8e-9ea7-30a362ba86ad
last-transition-from: ready
last-transition-at: 2026-12-03T00:35:09.569Z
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
- **Status**: review
- **Files**: `new:README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 and checks README brand asset links"
- shipped-in: `e6ce5bbce67b`
- review-state: in_review
- review-implementer: qwen-4-max

### S2 — Binding workflow and UX obligations for agents + validate gate
- **Status**: review
- **Files**: `AGENTS.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, `new:docs/delendai/PROJECT-POLICY.md`, `delendai.config.json`, `new:package.json`, `new:scripts/validate.mjs`, `new:.gitignore`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun run validate` exits 0 on the merged worktree"
- shipped-in: `e6ce5bbce67b`
- review-state: in_review
- review-implementer: qwen-4-max

## acceptance

- `bun run validate` exits 0 and checks README brand asset links
- `bun run validate` exits 0 on the merged worktree
